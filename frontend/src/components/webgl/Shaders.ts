/**
 * Shaders — GLSL vertex and fragment shader sources for the AutoMarts engine.
 * WebGL 1.0 (ES 1.00) for maximum browser support.
 */

export const VERT_SRC = `
  precision highp float;

  attribute vec3 aPosition;
  attribute vec3 aNormal;

  uniform mat4 uProjection;
  uniform mat4 uModelView;
  uniform mat4 uModel;

  uniform vec3 uNormalScale; // placeholder for scale correction

  varying vec3 vNormal;
  varying vec3 vWorldPos;
  varying vec3 vLocalPos;

  void main() {
    // Transform position to world
    vec4 worldPos = uModel * vec4(aPosition, 1.0);
    vWorldPos = worldPos.xyz;
    vLocalPos = aPosition;

    // Transform normal using inverse-transpose of model (approximate for our use)
    // uNormal is passed as mat3 via the upper 3x3 of uModel's inverse transpose
    // For simplicity we use a uniform mat3 uNormalMat
    mat3 nrm = mat3(uModel); // rotation part
    vNormal = normalize(nrm * aNormal);

    gl_Position = uProjection * uModelView * vec4(aPosition, 1.0);
  }
`;

export const FRAG_SRC = `
  precision highp float;

  varying vec3 vNormal;
  varying vec3 vWorldPos;
  varying vec3 vLocalPos;

  uniform vec3 uLightDir;     // world-space light direction (from light to surface)
  uniform vec3 uCamPos;       // camera world position
  uniform vec3 uAmbient;      // ambient color
  uniform vec3 uDiffuse;      // diffuse color (material base color)
  uniform vec3 uSpecular;    // specular highlight color
  uniform float uShininess;   // specular exponent
  uniform float uOpacity;     // opacity

  void main() {
    vec3 N = normalize(vNormal);
    vec3 L = normalize(uLightDir);
    vec3 V = normalize(uCamPos - vWorldPos);
    vec3 H = normalize(L + V);

    // Ambient
    vec3 ambient = uAmbient * uDiffuse;

    // Diffuse (Lambert with wrap)
    float diff = max(dot(N, -L), 0.0);
    vec3 diffuse = uDiffuse * diff;

    // Specular (Blinn-Phong)
    float spec = pow(max(dot(N, H), 0.0), uShininess);
    vec3 specular = uSpecular * spec;

    // Simple secondary fill light from below-front
    vec3 fillDir = normalize(vec3(0.3, -0.5, 0.8));
    float fill = max(dot(N, -fillDir), 0.0) * 0.15;
    vec3 fillLight = uDiffuse * fill * vec3(1.0, 0.95, 0.9);

    // Rim light for automotive look
    float rim = 1.0 - max(dot(N, V), 0.0);
    rim = pow(rim, 3.0);
    vec3 rimColor = vec3(0.25, 0.02, 0.02) * rim * 0.6;

    vec3 color = ambient + diffuse + specular + fillLight + rimColor;
    float alpha = uOpacity;

    gl_FragColor = vec4(color, alpha);
  }
`;

export const VERT_SRC_SIMPLE = `
  precision highp float;
  attribute vec3 aPosition;
  attribute vec3 aNormal;
  uniform mat4 uProjection;
  uniform mat4 uModelView;
  varying vec3 vNormal;
  varying vec3 vWorldPos;
  void main() {
    vec4 wp = uModelView * vec4(aPosition, 1.0);
    vWorldPos = wp.xyz;
    mat3 nrm = mat3(uModelView);
    vNormal = normalize(nrm * aNormal);
    gl_Position = uProjection * wp;
  }
`;

export const FRAG_SRC_SIMPLE = `
  precision highp float;
  varying vec3 vNormal;
  varying vec3 vWorldPos;
  uniform vec3 uAmbient;
  uniform vec3 uDiffuse;
  uniform float uOpacity;
  void main() {
    vec3 N = normalize(vNormal);
    vec3 L = normalize(vec3(0.5, 0.8, 1.0));
    float diff = max(dot(N, -L), 0.0);
    vec3 color = uAmbient * uDiffuse + uDiffuse * diff;
    gl_FragColor = vec4(color, uOpacity);
  }
`;
