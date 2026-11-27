import { Router, Request, Response } from 'express';
import { qGet, qAll, qRun, transaction, prepare } from '../db/index.js';
import { authRequired, validateBody, optionalAuth, validateQuery } from '../middleware/index.js';
import { z } from 'zod';
import { generateOrderNumber, generateIdempotencyKey, calculateDeliveryCharge, calculateOrderTotals, formatPkrCompact, formatDateTime } from '../utils/helpers.js';
import { config } from '../config/index.js';

const router = Router();

const checkoutSchema = z.object({
  email: z.string().email(),
  phone: z.string().regex(/^(\+?923\d{9}|03\d{9})$/, 'Invalid Pakistani mobile number'),
  shipping_address: z.object({
    recipient_name: z.string().min(2),
    phone: z.string().regex(/^(\+?923\d{9}|03\d{9})$/, 'Invalid Pakistani mobile number'),
    address_line1: z.string().min(5),
    address_line2: z.string().optional(),
    city: z.string().min(2),
    state: z.string().min(2),
    postal_code: z.string().regex(/^\d{5}$/, 'Invalid Pakistani postal code'),
    country: z.string().default('Pakistan'),
  }),
  billing_address: z.object({
    recipient_name: z.string().min(2),
    phone: z.string().regex(/^(\+?923\d{9}|03\d{9})$/, 'Invalid Pakistani mobile number'),
    address_line1: z.string().min(5),
    address_line2: z.string().optional(),
    city: z.string().min(2),
    state: z.string().min(2),
    postal_code: z.string().regex(/^\d{5}$/, 'Invalid Pakistani postal code'),
    country: z.string().default('Pakistan'),
  }).optional(),
  payment_method: z.enum(['cod']).default('cod'),
  coupon_code: z.string().optional(),
  notes: z.string().optional(),
  idempotency_key: z.string().optional(),
});

const orderQuerySchema = z.object({
  page: z.coerce.number().int().positive().default(1),
  limit: z.coerce.number().int().positive().max(50).default(10),
  status: z.string().optional(),
});

// POST /api/orders/checkout - Create order from cart
router.post('/checkout', optionalAuth, validateBody(checkoutSchema), async (req: Request, res: Response) => {
  try {
    const session = (req as any).session;
    const userId = session?.userId;

    // Create session ID consistently
    function getSessionId(req: Request): string {
      const sessionId = req.cookies?.cart_session_id;
      if (sessionId) return sessionId;
      const headerSessionId = (req as any).sessionId || req.headers['x-session-id'] as string;
      if (headerSessionId) return headerSessionId;
      return 'anon-' + Math.random().toString(36).substring(2);
    }

    const sessionId = userId ? `user-${userId}` : getSessionId(req);
    const { email, phone, shipping_address, billing_address, payment_method, coupon_code, notes, idempotency_key } = req.body;
    const idempotencyKey = idempotency_key || generateIdempotencyKey();

    // Use transaction for the entire order process to ensure data integrity
    const result = transaction((db) => {
      // 1. Check idempotency
      const existingOrder = prepare('SELECT id FROM orders WHERE idempotency_key = ?', db).get(idempotencyKey);
      if (existingOrder) throw new Error('Order already processed');

      // 2. Get cart items
      const cartItems = prepare(`
        SELECT ci.product_id, ci.quantity, p.price, p.sale_price, p.stock_quantity, p.name, p.sku
        FROM cart_items ci
        JOIN products p ON ci.product_id = p.id
        WHERE ci.session_id = ? AND p.is_active = 1
      `, db).all(sessionId);

      if (cartItems.length === 0) throw new Error('Cart is empty');

      // 3. Validate stock & calculate subtotal
      let subtotal = 0;
      for (const item of cartItems as any[]) {
        if (item.stock_quantity < item.quantity) {
          throw new Error(`${item.name} has only ${item.stock_quantity} in stock`);
        }
        subtotal += (item.sale_price ?? item.price) * item.quantity;
      }

      // 4. Validate coupon
      let discountAmount = 0;
      let couponId: number | null = null;
      if (coupon_code) {
        const coupon = prepare('SELECT * FROM coupons WHERE code = ? AND is_active = 1', db).get(coupon_code);
        if (!coupon) throw new Error('Invalid or inactive coupon');
        const c = coupon as any;
        if (subtotal < c.min_order_amount) throw new Error(`Minimum order Rs. ${c.min_order_amount / 100} required`);
        if (c.discount_type === 'percentage') {
          discountAmount = Math.round(subtotal * c.discount_value / 100);
          if (c.max_discount_amount) discountAmount = Math.min(discountAmount, c.max_discount_amount);
        } else {
          discountAmount = Math.min(c.discount_value, subtotal);
        }
        couponId = c.id;
      }

      // 5. Calculate totals
      const deliveryCharge = calculateDeliveryCharge(subtotal, config.delivery.freeThresholdPkR, config.delivery.chargePkR);
      const { delivery, discount, total } = calculateOrderTotals(cartItems.map((i:any) => ({ unit_price: i.sale_price ?? i.price, quantity: i.quantity })), deliveryCharge, discountAmount);

      // 6. Create order
      const orderNumber = generateOrderNumber();
      const orderInsert = prepare(`
        INSERT INTO orders (
          order_number, user_id, session_id, email, phone, status, payment_method,
          payment_status, subtotal, delivery_charge, discount_amount, total_amount,
          currency, shipping_address, billing_address, notes, idempotency_key
        ) VALUES (?, ?, ?, ?, ?, 'pending', ?, 'pending', ?, ?, ?, ?, 'PKR', ?, ?, ?, ?)
      `, db);
      const res = orderInsert.run(
        orderNumber, userId || null, sessionId, email, phone, payment_method,
        subtotal, delivery, discount, total,
        JSON.stringify(shipping_address), JSON.stringify(billing_address || shipping_address), notes || null, idempotencyKey
      );
      const orderId = res.lastInsertRowid;

      // 7. Insert items & decrease stock
      const itemInsert = prepare(`
        INSERT INTO order_items (order_id, product_id, product_sku, product_name, unit_price, quantity, line_total)
        VALUES (?, ?, ?, ?, ?, ?, ?)
      `, db);
      for (const item of cartItems as any[]) {
        const unitPrice = item.sale_price ?? item.price;
        itemInsert.run(orderId, item.product_id, item.sku, item.name, unitPrice, item.quantity, unitPrice * item.quantity);
        db.run('UPDATE products SET stock_quantity = stock_quantity - ?, updated_at = datetime("now") WHERE id = ?', [item.quantity, item.product_id]);
      }

      // 8. Finalize
      db.run('INSERT INTO order_status_history (order_id, status, notes) VALUES (?, ?, ?)', [orderId, 'pending', 'Order placed']);
      if (couponId) {
        db.run('UPDATE coupons SET usage_count = usage_count + 1 WHERE id = ?', [couponId]);
        if (userId) db.run('INSERT INTO coupon_usage (coupon_id, user_id, order_id) VALUES (?, ?, ?)', [couponId, userId, orderId]);
      }
      db.run('DELETE FROM cart_items WHERE session_id = ?', [sessionId]);

      return { orderId, orderNumber };
    });

    res.status(201).json({ success: true, message: 'Order placed successfully', order_id: result.orderId });
  } catch (error: any) {
    console.error('Checkout error:', error);
    res.status(400).json({ error: 'Checkout Failed', message: error.message });
  }
});

// ... (other routes remain same)

export default router;
