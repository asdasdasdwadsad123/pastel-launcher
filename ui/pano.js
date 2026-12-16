// 파노라마 배경: 360도 이미지를 3D 카메라 시점으로 투영해서 일정한 속도로 천천히 회전시킵니다.
// 아래 숫자만 바꾸면 속도/시야/방향을 조절할 수 있습니다.
(function () {
  const CFG = {
    secondsPerTurn: 200,   // 한 바퀴 도는 데 걸리는 시간(초). 클수록 느립니다.
    direction: -1,         // 1 또는 -1 (회전 방향)
    vfov: 102,             // 세로 시야각(도). 102 = 원본 클립과 같은 시점
    pitch: 0.0,            // 위/아래 각도(라디안). 양수=위쪽을 봄
    maxFps: 30,
    panoHeight: 2064,      // 파노라마 이미지 높이(px)
    focal: 848.932,        // 원통 투영 초점거리(px) = 이미지 폭 / (2π)
  };
  const canvas = document.getElementById("pano");
  const fail = () => document.body.classList.add("nowebgl");
  const gl = canvas && canvas.getContext("webgl2", { antialias: false, alpha: false });
  if (!gl || !window.PANORAMA_DATA) return fail();

  const vs = `#version 300 es
  void main(){ vec2 p = vec2((gl_VertexID<<1)&2, gl_VertexID&2); gl_Position = vec4(p*2.0-1.0, 0.0, 1.0); }`;
  const fs = `#version 300 es
  precision highp float; uniform sampler2D uTex; uniform vec2 uRes; uniform float uYaw, uTan, uF, uH, uPitch, uDim; out vec4 o;
  const float PI = 3.14159265359;
  void main(){
    vec2 p = gl_FragCoord.xy / uRes * 2.0 - 1.0;
    vec3 d = normalize(vec3(p.x * uRes.x / uRes.y * uTan, p.y * uTan, -1.0));
    float cp = cos(uPitch), sp = sin(uPitch);
    d = vec3(d.x, d.y * cp - d.z * sp, d.y * sp + d.z * cp);
    float theta = atan(d.x, -d.z) + uYaw;
    float v = d.y / length(d.xz);
    o = vec4(texture(uTex, vec2(theta / (2.0 * PI), 0.5 - v * uF / uH)).rgb * uDim, 1.0);
  }`;
  const sh = (t, s) => { const x = gl.createShader(t); gl.shaderSource(x, s); gl.compileShader(x); if (!gl.getShaderParameter(x, gl.COMPILE_STATUS)) throw new Error(gl.getShaderInfoLog(x)); return x; };
  let pr;
  try {
    pr = gl.createProgram(); gl.attachShader(pr, sh(gl.VERTEX_SHADER, vs)); gl.attachShader(pr, sh(gl.FRAGMENT_SHADER, fs)); gl.linkProgram(pr);
    if (!gl.getProgramParameter(pr, gl.LINK_STATUS)) throw new Error(gl.getProgramInfoLog(pr));
  } catch (e) { console.error(e); return fail(); }
  gl.useProgram(pr);
  const U = (n) => gl.getUniformLocation(pr, n);
  const tex = gl.createTexture();
  let ready = false, yaw = 0, frozen = false, paused = false, dim = 0.84;   // 시작 화면(홈)은 조금 더 어둡게

  const img = new Image();
  img.onload = () => {
    gl.bindTexture(gl.TEXTURE_2D, tex);
    let src = img; const mx = gl.getParameter(gl.MAX_TEXTURE_SIZE);
    if (img.width > mx) {                       // 오래된 GPU: 텍스처 한계보다 크면 줄여서 사용
      const c = document.createElement("canvas"); c.width = mx; c.height = Math.round(img.height * mx / img.width);
      c.getContext("2d").drawImage(img, 0, 0, c.width, c.height); src = c;
    }
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGB, gl.RGB, gl.UNSIGNED_BYTE, src);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.REPEAT);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
    ready = true; document.body.classList.add("panoready"); draw();
  };
  img.onerror = fail;
  img.src = window.PANORAMA_DATA;

  function resize() {
    const dpr = Math.min(window.devicePixelRatio || 1, 2);   // 고해상도(배율 높은) 화면에서도 선명하게
    const w = Math.max(2, Math.floor(window.innerWidth * dpr)), h = Math.max(2, Math.floor(window.innerHeight * dpr));
    if (canvas.width !== w || canvas.height !== h) { canvas.width = w; canvas.height = h; }
    gl.viewport(0, 0, w, h);
  }
  function draw() {
    if (!ready) return;
    resize();
    gl.uniform1i(U("uTex"), 0);
    gl.uniform2f(U("uRes"), canvas.width, canvas.height);
    gl.uniform1f(U("uYaw"), yaw);
    gl.uniform1f(U("uTan"), Math.tan((CFG.vfov * Math.PI) / 360));
    gl.uniform1f(U("uF"), CFG.focal);
    gl.uniform1f(U("uH"), CFG.panoHeight);
    gl.uniform1f(U("uPitch"), CFG.pitch);
    gl.uniform1f(U("uDim"), dim);
    gl.drawArrays(gl.TRIANGLES, 0, 3);
  }
  let last = performance.now();
  function loop(now) {
    requestAnimationFrame(loop);
    if (paused || document.hidden) { last = now; return; }   // 게임 실행 중/창이 가려졌을 때는 아예 그리지 않음
    const dt = now - last;
    if (dt < 1000 / CFG.maxFps) return;
    last = now;
    if (!frozen) yaw += CFG.direction * ((2 * Math.PI) / CFG.secondsPerTurn) * Math.min(dt, 100) / 1000;
    draw();
  }
  requestAnimationFrame(loop);
  window.addEventListener("resize", draw);
  window.__pano = {
    setYaw(r) { frozen = true; yaw = r; draw(); },       // 테스트/미리보기용
    setDim(v) { dim = v; draw(); },                      // 화면별 밝기 (홈 화면을 조금 더 어둡게)
    pause(p) { paused = !!p; },
  };   // 테스트/미리보기용
})();
