(() => {
  'use strict';

  const targetSelector = '[data-breakable="letters"], [data-breakable="block"]';
  const excluded = '[data-cs-exclude]';
  const highlightName = 'cs-erased-letters';
  const hiddenClass = 'cs-erased-block';
  const radius = 6;
  const clamp = (value, min, max) => Math.min(Math.max(value, min), max);
  const french = new Intl.NumberFormat('fr');
  let session;

  function collectTargets(width, height, floor, destroyed, scope = document, unbounded = false) {
    const targets = [];
    const segmenter = new Intl.Segmenter('fr', { granularity: 'grapheme' });
    const add = (target, rect) => {
      if (!rect.width || !rect.height) return;
      const left = unbounded ? rect.left : Math.max(0, rect.left);
      const right = unbounded ? rect.right : Math.min(width, rect.right);
      const top = unbounded ? rect.top : Math.max(0, rect.top);
      const bottom = unbounded ? rect.bottom : Math.min(floor - 28, height, rect.bottom);
      if (right - left >= 2 && bottom - top >= 2) {
        targets.push({ ...target, left, right, top, bottom });
      }
    };

    for (const element of scope.querySelectorAll(targetSelector)) {
      if (element.closest(excluded) || getComputedStyle(element).display === 'none') continue;
      const owner = element.parentElement?.closest(targetSelector);
      if (owner?.dataset.breakable === 'block' && !owner.querySelector(excluded)) continue;
      const removed = destroyed.get(element);
      if (element.dataset.breakable === 'block') {
        if (!removed?.has(element) && !element.querySelector(excluded) &&
            getComputedStyle(element).visibility === 'visible') {
          add({ element, key: element }, element.getBoundingClientRect());
        }
        continue;
      }
      const walker = document.createTreeWalker(element, NodeFilter.SHOW_TEXT);
      while (walker.nextNode()) {
        const node = walker.currentNode;
        const parent = node.parentElement;
        if (parent.closest(excluded) || parent.closest(targetSelector) !== element ||
            getComputedStyle(parent).visibility !== 'visible') continue;
        const style = getComputedStyle(parent);
        const font = `${style.fontWeight} ${style.fontSize} ${style.fontFamily}`;
        for (const { index, segment } of segmenter.segment(node.data)) {
          if (!segment.trim() || removed?.get(node)?.has(index)) continue;
          const range = document.createRange();
          range.setStart(node, index);
          range.setEnd(node, index + segment.length);
          add({ element, key: node, index, range, segment, font, color: style.color },
            range.getBoundingClientRect());
        }
      }
    }
    return targets;
  }

  // Sweep the ball centre against a rectangle expanded by its radius.
  function sweep(ball, dx, dy, rect, padding = radius) {
    let entry = -Infinity;
    let exit = Infinity;
    let nx = 0;
    let ny = 0;
    for (const [position, motion, low, high, axis] of [
      [ball.x, dx, rect.left - padding, rect.right + padding, 'x'],
      [ball.y, dy, rect.top - padding, rect.bottom + padding, 'y']
    ]) {
      if (motion === 0) {
        if (position < low || position > high) return null;
        continue;
      }
      const a = (low - position) / motion;
      const b = (high - position) / motion;
      const near = Math.min(a, b);
      exit = Math.min(exit, Math.max(a, b));
      if (near > entry) {
        entry = near;
        nx = axis === 'x' ? -Math.sign(motion) : 0;
        ny = axis === 'y' ? -Math.sign(motion) : 0;
      }
    }
    return entry <= exit && entry <= 1 && exit > 0
      ? { time: Math.max(0, entry), nx, ny }
      : null;
  }

  const bonuses = [
    { type: 'multi', glyph: '×3', label: 'Multiballe' },
    { type: 'wide', glyph: '↔', label: 'Plateforme élargie' },
    { type: 'slow', glyph: '↓', label: 'Balle ralentie' },
    { type: 'power', glyph: '✦', label: 'Balle surpuissante' }
  ];

  // Geometry is drawn in a perspective view whose z=0 plane matches DOM pixels.
  // Gameplay stays in that plane while debris can travel towards and away from the viewer.
  function createRenderer(canvas) {
    const gl = canvas.getContext('webgl', { alpha: true, antialias: true, depth: true });
    if (!gl) return null;
    const program = gl.createProgram();
    const sources = [
      [gl.VERTEX_SHADER, `
        attribute vec3 position, normal;
        uniform vec2 viewport;
        uniform vec3 center, size;
        uniform vec2 rotation, drift;
        varying vec3 vNormal, vPosition, vLocal;
        vec3 rotate(vec3 p) {
          float a = sin(rotation.x), b = cos(rotation.x);
          float c = sin(rotation.y), d = cos(rotation.y);
          p = vec3(p.x, b*p.y-a*p.z, a*p.y+b*p.z);
          return vec3(d*p.x+c*p.z, p.y, -c*p.x+d*p.z);
        }
        void main() {
          vLocal = position;
          vPosition = rotate(position * size) + center;
          vNormal = rotate(normalize(normal / size));
          vec2 xy = (vPosition.xy + drift * vPosition.z) / viewport * 2.0 - 1.0;
          gl_Position = vec4(xy * vec2(1., -1.), -vPosition.z / 260., 1.0 - vPosition.z / 640.);
        }`],
      [gl.FRAGMENT_SHADER, `
        precision mediump float;
        uniform vec3 color, beacon;
        uniform float material, opacity, clock;
        varying vec3 vNormal, vPosition, vLocal;
        void main() {
          vec3 n = normalize(vNormal);
          vec3 key = normalize(vec3(-.5, -.8, 1.));
          vec3 lamp = beacon - vPosition + vec3(0., 0., 24.);
          float rim = pow(1.0 - abs(n.z), 2.);
          float diffuse = max(dot(n, key), 0.);
          float shine = pow(max(dot(n, normalize(key+vec3(0.,0.,1.))),0.), 18.);
          float bounce = max(dot(n, normalize(lamp)),0.) / (1. + length(lamp) * .014);
          vec3 result = color * (.22 + diffuse*.67) + vec3(.24,.62,1.)*bounce;
          if (material == 1.) {
            result += vec3(.45,.75,1.)*(shine*.7+rim*.27);
          } else if (material == 2.) {
            result = color*(.42+.45*diffuse)+vec3(.48,.82,1.)*(rim*.7+shine*.45);
          } else if (material == 3.) {
            float bands = sin(vLocal.y * 22. + clock * 4. + vLocal.x * 6.)*.5+.5;
            float core = pow(max(n.z,0.), 5.);
            result = color*(.69 + bands*.34 + rim*.4) + vec3(.88,.96,1.)*(shine*.28+core*.61);
          }
          gl_FragColor = vec4(result * opacity, opacity);
        }`]
    ];
    for (const [type, source] of sources) {
      const shader = gl.createShader(type);
      gl.shaderSource(shader, source);
      gl.compileShader(shader);
      gl.attachShader(program, shader);
      gl.deleteShader(shader);
    }
    gl.linkProgram(program);
    const extension = gl.getExtension('WEBGL_lose_context');
    if (!gl.getProgramParameter(program, gl.LINK_STATUS)) {
      gl.deleteProgram(program);
      extension?.loseContext();
      return null;
    }

    gl.useProgram(program);
    const attributes = ['position', 'normal'].map(name => gl.getAttribLocation(program, name));
    const uniforms = Object.fromEntries(
      ['viewport', 'center', 'size', 'rotation', 'drift', 'color', 'beacon', 'material', 'opacity', 'clock']
        .map(name => [name, gl.getUniformLocation(program, name)])
    );
    for (const location of attributes) gl.enableVertexAttribArray(location);
    gl.enable(gl.DEPTH_TEST);
    gl.enable(gl.BLEND);
    gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA);

    function upload(data) {
      const buffer = gl.createBuffer();
      gl.bindBuffer(gl.ARRAY_BUFFER, buffer);
      gl.bufferData(gl.ARRAY_BUFFER, new Float32Array(data), gl.STATIC_DRAW);
      return { buffer, count: data.length / 6 };
    }

    function prism(outline) {
      const data = [];
      const top = outline.map(([x,y]) => [x,y,1]);
      const bottom = outline.map(([x,y]) => [x,y,-1]);
      const face = (a,b,c,n) => data.push(...a,...n,...b,...n,...c,...n);
      for (let i=1; i<outline.length-1; i++) {
        face(top[0],top[i],top[i+1],[0,0,1]);
        face(bottom[0],bottom[i+1],bottom[i],[0,0,-1]);
      }
      for (let i=0; i<outline.length; i++) {
        const j = (i+1) % outline.length;
        const x = top[j][1]-top[i][1], y = top[i][0]-top[j][0];
        const length = Math.hypot(x,y);
        const normal = [x/length,y/length,0];
        face(top[i], bottom[i], bottom[j], normal);
        face(top[i], bottom[j], top[j], normal);
      }
      return upload(data);
    }

    function sphere() {
      const data = [];
      const point = (latitude, longitude) => [
        Math.sin(latitude)*Math.cos(longitude), Math.cos(latitude), Math.sin(latitude)*Math.sin(longitude)
      ];
      for (let i=0; i<12; i++) for (let j=0; j<20; j++) {
        const a = i*Math.PI/12, b = (i+1)*Math.PI/12;
        const c = j*Math.PI/10, d = (j+1)*Math.PI/10;
        const p = point(a,c), q = point(b,c), r = point(b,d), s = point(a,d);
        data.push(...p,...p,...q,...q,...r,...r,...p,...p,...r,...r,...s,...s);
      }
      return upload(data);
    }

    const meshes = {
      orb: sphere(),
      block: prism([[-1,-1],[1,-1],[1,1],[-1,1]]),
      rail: prism([[-1,-.38],[-.90,-1],[.90,-1],[1,-.38],[.96,1],[-.96,1]]),
      shard: prism([[-.9,-.85],[.9,-.43],[.38,1]])
    };
    let bound;
    function draw(shape, x,y,z, sx,sy,sz, rx,ry, color, material, opacity = 1) {
      const mesh = meshes[shape];
      if (mesh !== bound) {
        bound = mesh;
        gl.bindBuffer(gl.ARRAY_BUFFER, mesh.buffer);
        gl.vertexAttribPointer(attributes[0], 3, gl.FLOAT, false, 24, 0);
        gl.vertexAttribPointer(attributes[1], 3, gl.FLOAT, false, 24, 12);
      }
      gl.uniform3f(uniforms.center, x,y,z);
      gl.uniform3f(uniforms.size, sx,sy,sz);
      gl.uniform2f(uniforms.rotation, rx,ry);
      gl.uniform3fv(uniforms.color, color);
      gl.uniform1f(uniforms.material, material);
      gl.uniform1f(uniforms.opacity, opacity);
      gl.drawArrays(gl.TRIANGLES, 0, mesh.count);
    }

    const cyan = [0.26, 0.84, 1], hot = [1, 0.47, 0.18], alloy = [0.17, 0.32, 0.42];
    return {
      get available() { return !gl.isContextLost(); },
      paint(width, height, clock, paddle, paddleWidth, floor, balls, debris, energy, arrival, reduced, fever) {
        gl.viewport(0,0,canvas.width,canvas.height);
        gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);
        gl.uniform2f(uniforms.viewport, width, height);
        gl.uniform1f(uniforms.clock, reduced ? 0 : clock);
        gl.uniform2f(uniforms.drift, reduced ? 0 : (paddle/width-.5)*.24, reduced ? 0 : -.10);
        const lamp = balls[0] || { x: paddle, y: floor };
        gl.uniform3f(uniforms.beacon, lamp.x, lamp.y, 36);
        const hue = reduced ? 0 : clock * 8;
        const feverColor = fever ? [0,2,4].map(phase => .55 + Math.sin(hue + phase) * .44) : cyan;
        if (arrival > 0) {
          const y = floor+5+(1-arrival)*24;
          draw('rail', paddle,y,-1, paddleWidth/2,4.7,9, .37,0, fever ? feverColor : alloy,1,arrival);
          draw('rail', paddle,y-3,6, paddleWidth*.43,1.15,3, .37,0, feverColor,3,arrival);
          for (const side of [-1,1]) {
            draw('block', paddle+side*paddleWidth*.42,y,5, 3.2,3.8,4, .37,0, hot,3,arrival);
          }
          for (const ball of balls) {
            draw('orb', ball.x,ball.y,1, 5.9,5.9,6.2, reduced ? 0 : clock,0, fever ? feverColor : energy ? hot : cyan,3,arrival);
          }
        }
        gl.depthMask(false);
        const farToNear = [...debris].sort((a,b) => a.z-b.z);
        for (const piece of farToNear) {
          draw(piece.shape, piece.x,piece.y,piece.z, piece.sx,piece.sy,piece.sz,
            piece.rx,piece.ry, piece.color,piece.material,Math.min(1,piece.life*4) * (piece.material === 2 ? .72 : 1));
        }
        gl.depthMask(true);
      },
      destroy() {
        for (const { buffer } of Object.values(meshes)) gl.deleteBuffer(buffer);
        gl.deleteProgram(program);
        extension?.loseContext();
      }
    };
  }

  const materials = {
    stone: { shade: [0.77,0.68,0.54], surface: 0, gravity: 720, depth: 4 },
    metal: { shade: [0.45,0.68,0.81], surface: 1, gravity: 635, depth: 3 },
    glass: { shade: [0.36,0.82,0.99], surface: 2, gravity: 490, depth: 1.2 },
    energy: { shade: [1,0.55,0.25], surface: 3, gravity: 245, depth: 1.8 }
  };

  // MediaPipe provides landmarks. Gesture labels and actions are game rules.
  function readHand(points) {
    const [wrist] = points;
    const distance = (a, b) => Math.hypot(a.x - b.x, a.y - b.y, (a.z - b.z) * .55);
    const palm = [0, 5, 9, 13, 17].map(index => points[index]);
    const size = distance(wrist, points[9]);
    const opened = [5, 9, 13, 17].map(base => {
      const [mcp, pip, , tip] = points.slice(base, base + 4);
      const straight = distance(mcp, tip) / Math.max(.001, distance(mcp, pip) + distance(pip, tip));
      return straight > .84 && distance(wrist, tip) > distance(wrist, pip) * 1.14;
    });
    const [index, middle, ring, pinky] = opened;
    const pinch = distance(points[4], points[8]) < size * .29 &&
      (middle || ring || pinky || distance(wrist, points[8]) > size * 1.22);
    let gesture = 'neutral';
    if (pinch) gesture = 'pinch';
    else if (opened.every(Boolean)) gesture = 'open';
    else if (index && middle && !ring && !pinky &&
        distance(points[8], points[12]) > size * .45) gesture = 'fever';
    else if (index && !middle && !ring && !pinky) gesture = 'aim';
    else if (!opened.some(Boolean) && [8, 12, 16, 20].every(tip =>
      distance(wrist, points[tip]) < size * 1.36)) gesture = 'fist';
    const rise = points[5].y - points[8].y;
    return {
      gesture, size,
      x: 1 - palm.reduce((total, point) => total + point.x, 0) / palm.length,
      angle: rise > .025 ? Math.atan2(points[5].x - points[8].x, rise) : Number.NaN,
      points
    };
  }

  // Intersect four moving half-planes. Each face can move independently as a cartel grows.
  function sweepMoving(ball, dx, dy, start, end) {
    let entry = -Infinity, exit = Infinity, nx = 0, ny = 0;
    for (const [gap, delta, x, y] of [
      [ball.x - start.left + radius, dx - (end.left - start.left), -1, 0],
      [start.right + radius - ball.x, end.right - start.right - dx, 1, 0],
      [ball.y - start.top + radius, dy - (end.top - start.top), 0, -1],
      [start.bottom + radius - ball.y, end.bottom - start.bottom - dy, 0, 1]
    ]) {
      if (Math.abs(delta) < .000001) {
        if (gap < 0) return null;
      } else if (delta > 0) {
        if (-gap / delta > entry) {
          entry = -gap / delta;
          nx = x;
          ny = y;
        }
      } else {
        exit = Math.min(exit, -gap / delta);
      }
    }
    return entry <= exit && entry <= 1 && exit > 0
      ? { time: Math.max(0, entry), nx, ny }
      : null;
  }

  function movingAim(origin, velocity, width, floor, paddle, rail, targets, project) {
    const ball = { ...origin };
    const points = [[ball.x, ball.y]];
    let elapsed = 0, walls = 0;
    while (elapsed < 2.5) {
      const dt = 1/30;
      const dx = ball.vx * velocity * dt, dy = ball.vy * velocity * dt;
      const hit = nextContact(ball, dx, dy, width, floor, paddle, rail, targets, project, elapsed, dt);
      const exit = dy > 0 ? Math.max(0, (floor-radius-ball.y)/dy) : 1;
      const fraction = Math.min(1, hit.time, exit);
      ball.x += dx * fraction;
      ball.y += dy * fraction;
      elapsed += dt * fraction;
      if (hit.type && hit.time <= fraction || fraction < 1) points.push([ball.x, ball.y]);
      if (hit.type === 'target' && hit.time <= fraction) {
        return { points, target: project(hit.target, elapsed) };
      }
      if (exit < 1 && exit < hit.time || hit.type === 'paddle') break;
      if (hit.type === 'wall') {
        if (++walls > 2) break;
        if (hit.nx) ball.vx *= -1;
        if (hit.ny) ball.vy *= -1;
        ball.x += hit.nx*.04;
        ball.y += hit.ny*.04;
      }
    }
    if (!points.at(-1) || points.at(-1)[0] !== ball.x || points.at(-1)[1] !== ball.y) {
      points.push([ball.x, ball.y]);
    }
    return { points };
  }

  function nextContact(ball, dx, dy, width, floor, paddle, rail, targets, project, elapsed = 0, dt = 0) {
    let best = { time: 1.00001 };
    function consider(contact, type, target) {
      if (contact && contact.time >= 0 && contact.time <= 1 && contact.time < best.time) {
        best = { ...contact, type, target };
      }
    }
    if (dx < 0) consider({ time: (radius - ball.x) / dx, nx: 1, ny: 0 }, 'wall');
    if (dx > 0) consider({ time: (width - radius - ball.x) / dx, nx: -1, ny: 0 }, 'wall');
    if (dy < 0) consider({ time: (radius - ball.y) / dy, nx: 0, ny: 1 }, 'wall');
    if (dy > 0 && ball.y <= floor - radius) {
      const t = (floor - radius - ball.y) / dy;
      if (Math.abs(ball.x + dx * t - paddle) <= rail / 2 + radius) {
        consider({ time: t, nx: 0, ny: -1 }, 'paddle');
      }
    }
    for (const target of targets) {
      if (project) {
        const start = project(target, elapsed);
        const end = project(target, elapsed + dt);
        if (start && end) consider(sweepMoving(ball, dx, dy, start, end), 'target', target);
        continue;
      }
      const basic = ball.x + Math.min(0, dx) <= target.right + radius &&
        ball.x + Math.max(0, dx) >= target.left - radius &&
        ball.y + Math.min(0, dy) <= target.bottom + radius &&
        ball.y + Math.max(0, dy) >= target.top - radius;
      if (basic) consider(sweep(ball, dx, dy, target), 'target', target);
    }
    return best;
  }

  function departure(paddle, floor, vx) {
    return { x: paddle, y: floor - radius - 2, vx, vy: -Math.sqrt(1 - vx * vx) };
  }

  function projectedPath(origin, width, floor, paddle, rail, targets, budget = Infinity) {
    const ball = { ...origin };
    const points = [[ball.x, ball.y]];
    let target;
    // Show two wall rebounds and continue as far as the next contact.
    for (let leg = 0; leg < 3; leg++) {
      const travel = Math.min(budget, Math.hypot(width, floor) * 2);
      const dx = ball.vx * travel;
      const dy = ball.vy * travel;
      const hit = nextContact(ball, dx, dy, width, floor, paddle, rail, targets);
      const exit = dy > 0 ? Math.max(0, (floor - radius - ball.y) / dy) : 1;
      const length = Math.min(hit.time, exit, 1);
      ball.x += dx * length;
      ball.y += dy * length;
      points.push([ball.x, ball.y]);
      budget -= travel * length;
      if (hit.type !== 'wall' || hit.time > length || budget <= 0) {
        if (hit.type === 'target' && hit.time <= length) target = hit.target;
        break;
      }
      if (hit.nx) ball.vx *= -1;
      if (hit.ny) ball.vy *= -1;
      ball.x += hit.nx * .04;
      ball.y += hit.ny * .04;
    }
    return { points, target };
  }

  function paintAim(ctx, { points, target }, locked = false) {
    ctx.save();
    ctx.strokeStyle = locked ? '#ffc48f' : '#9decff';
    ctx.fillStyle = ctx.strokeStyle;
    ctx.shadowColor = ctx.strokeStyle;
    ctx.shadowBlur = 7;
    ctx.lineWidth = 1.65;
    ctx.setLineDash([6, 6]);
    ctx.beginPath();
    points.forEach(([x, y], i) => ctx[i ? 'lineTo' : 'moveTo'](x, y));
    ctx.stroke();
    ctx.setLineDash([]);
    for (const [x, y] of points.slice(1)) {
      ctx.beginPath();
      ctx.arc(x, y, 3, 0, Math.PI * 2);
      ctx.fill();
    }
    if (target) {
      const { left, top, right, bottom } = target;
      ctx.fillStyle = locked ? '#ffc48f28' : '#9decff28';
      ctx.fillRect(left, top, right-left, bottom-top);
      ctx.strokeRect(left, top, right-left, bottom-top);
    }
    ctx.restore();
  }

  function createGuide(dialog) {
    const panel = dialog.querySelector('.cs-neural-guide');
    const canvas = panel.querySelector('canvas');
    const ctx = canvas.getContext('2d');
    const stepLabel = panel.querySelector('.cs-guide-step');
    const title = panel.querySelector('h3');
    const detail = panel.querySelector('.cs-guide-detail');
    const feedback = panel.querySelector('.cs-guide-feedback');
    const optional = panel.querySelector('.cs-guide-optional');
    const freeButton = dialog.querySelector('.cs-guide-free');
    const lessons = [
      ['Place ta main à gauche', 'Place ta paume dans la moitié gauche de l’aperçu, puis mémorise la borne.', 'open'],
      ['Place ta main à droite', 'Écarte ta paume vers la droite, puis mémorise cette borne.', 'open'],
      ['Paume ouverte · Déplace le dispositif', 'Déplace la plateforme d’un côté à l’autre de la piste.', 'open'],
      ['Index tendu · Vise', 'Oriente ton index vers la cible ambre. Elle s’illumine quand le tir l’atteint.', 'aim'],
      ['Poing fermé · Charge', 'Ferme le poing et maintiens-le jusqu’à ce que la jauge se remplisse.', 'fist'],
      ['Ouvre la main · Tire', 'Ouvre ta paume pour lancer la sphère de test.', 'open'],
      ['Pincement · Capture', 'Rapproche le pouce et l’index pour armer la capture.', 'pinch'],
      ['Geste en V · FEVER', 'Tends l’index et le majeur pour activer FEVER dans le simulateur.', 'fever'],
      ['Deux paumes · Pause', 'Maintiens deux paumes ouvertes une seconde. Cette étape est facultative.', 'pause'],
      ['Entraînement libre', 'Essaie un tir, la capture ou FEVER autant de fois que tu veux.', 'aim']
    ];
    const width = 300, floor = 121, rail = 50;
    const target = { left: 200, top: 16, right: 242, bottom: 40 };
    let step = 0, paddle = width / 2, dx = .43, ball, nextAt = 0, previous = 0;
    let minPaddle, maxPaddle, charge = 0, catchReady = false, fever = 0, paused = false;
    const reduced = matchMedia('(prefers-reduced-motion: reduce)');

    function setStep(index) {
      step = index;
      nextAt = 0;
      const [heading, description] = lessons[step];
      stepLabel.textContent = step === 9 ? 'SIMULATEUR IRIS' : `TUTORIEL IRIS · ${step + 1} / 9`;
      title.textContent = heading;
      detail.textContent = description;
      feedback.textContent = step === 9 ? 'Aucune vie ni point engagé.' : 'En attente du geste.';
      optional.hidden = step !== 8;
      freeButton.hidden = step < 2 || step === 9;
      if (step === 2) {
        paddle = width / 2;
        minPaddle = maxPaddle = paddle;
      }
      if (step === 3) {
        paddle = width / 2;
        dx = 0;
      }
      if (step < 2) {
        ball = undefined;
        paused = catchReady = false;
        charge = fever = 0;
      }
    }

    function validate(message, delay = 450) {
      if (nextAt || step === 9) return;
      feedback.textContent = message;
      nextAt = performance.now() + delay;
    }

    function handGlyph(x, y, gesture, mirror = 1) {
      ctx.save();
      ctx.translate(x, y);
      ctx.scale(mirror, 1);
      const fingers = {
        open: [23, 29, 24, 17], aim: [30, 8, 8, 7], fist: [8, 8, 8, 7],
        pinch: [15, 24, 20, 15], fever: [27, 30, 8, 7]
      }[gesture];
      ctx.strokeStyle = ctx.fillStyle = '#9decff';
      ctx.lineWidth = 1.5;
      for (let i = 0; i < fingers.length; i++) {
        const base = (i - 1.5) * 7;
        const spread = gesture === 'fever' && i < 2 ? (i * 2 - 1) * 6 : (i - 1.5) * 2;
        ctx.beginPath();
        ctx.moveTo(base * .38, 15);
        ctx.lineTo(base, 0);
        ctx.lineTo(base + spread, -fingers[i]);
        ctx.stroke();
        ctx.fillRect(base + spread - 1, -fingers[i] - 1, 2, 2);
      }
      ctx.beginPath();
      ctx.moveTo(-2, 15);
      ctx.lineTo(-15, 2);
      ctx.lineTo(gesture === 'pinch' ? -13 : -20, gesture === 'pinch' ? -15 : -7);
      ctx.stroke();
      ctx.restore();
    }

    function draw(now) {
      if (!ctx || panel.hidden) return;
      const delta = previous ? Math.min((now - previous) / 1000, .04) : 0;
      previous = now;
      if (nextAt && now >= nextAt) setStep(step + 1);
      if (ball && !paused) {
        const dx = ball.vx * ball.speed * delta;
        const dy = ball.vy * ball.speed * delta;
        const contact = nextContact(ball, dx, dy, width, floor, paddle, rail, [target]);
        const fraction = Math.min(1, contact.time);
        ball.x += dx * fraction;
        ball.y += dy * fraction;
        if (contact.type === 'target' || ball.y > floor + 12 || (contact.type === 'paddle' && catchReady)) {
          if (contact.type === 'target' && step === 9) feedback.textContent = 'Cible touchée.';
          if (contact.type === 'paddle') {
            catchReady = false;
            feedback.textContent = 'Sphère capturée. Tu peux viser de nouveau.';
          }
          ball = undefined;
        } else if (contact.type) {
          if (contact.nx) ball.vx *= -1;
          if (contact.ny) ball.vy *= -1;
          ball.x += contact.nx * .04;
          ball.y += contact.ny * .04;
        }
      }
      ctx.clearRect(0, 0, width, 140);
      ctx.strokeStyle = '#519dae55';
      ctx.strokeRect(.5, .5, width - 1, floor);
      const phase = reduced.matches ? 1 : (Math.sin(now / 310) + 1) / 2;
      if (step < 2 || step >= 4 && step <= 8) {
        let gesture = lessons[step][2];
        if (!reduced.matches && (step === 4 || step === 5)) gesture = phase > .5 ? gesture : step === 4 ? 'open' : 'fist';
        const x = step === 0 ? 138 - 66 * phase : step === 1 ? 162 + 66 * phase : 64;
        handGlyph(x, 66, gesture === 'pause' ? 'open' : gesture);
        if (gesture === 'pause') handGlyph(x + 46, 66, 'open', -1);
        ctx.strokeStyle = '#7cefff55';
        ctx.beginPath();
        ctx.moveTo(32, 96);
        ctx.lineTo(step < 2 ? 268 : 104, 96);
        ctx.stroke();
      }
      if (step >= 2) {
        const path = projectedPath(departure(paddle, floor, dx), width, floor, paddle, rail, [target]);
        ctx.fillStyle = '#ffc48f44';
        ctx.fillRect(target.left, target.top, target.right-target.left, target.bottom-target.top);
        ctx.strokeStyle = '#ffc48f';
        ctx.strokeRect(target.left, target.top, target.right-target.left, target.bottom-target.top);
        ctx.fillStyle = fever > now ? '#f69aff' : catchReady ? '#ffc48f' : '#9decff';
        ctx.fillRect(paddle - rail/2, floor, rail, 4);
        if (!ball) paintAim(ctx, path, charge > 0);
        ctx.beginPath();
        ctx.arc(ball?.x ?? paddle, ball?.y ?? (floor-radius-2), 3 + charge*3, 0, Math.PI*2);
        ctx.fill();
        if (step === 2 || step === 3) {
          handGlyph(step === 2 ? 48 + phase*40 : 64, 65, lessons[step][2]);
        }
        if (step === 4 || step === 5) {
          ctx.fillStyle = '#183846';
          ctx.fillRect(18, 106, 92, 4);
          ctx.fillStyle = '#ffc48f';
          ctx.fillRect(18, 106, 92 * Math.max(charge, phase), 4);
        }
      }
    }

    return {
      draw, setStep,
      calibrationReady(ready) {
        const label = ready ? 'Paume détectée · borne prête à mémoriser.' : 'En attente d’une paume dans cette moitié.';
        if (feedback.textContent !== label) feedback.textContent = label;
      },
      show(visible) { panel.hidden = !visible; previous = 0; },
      state() { return step >= 6 && step < 9 || ball ? 'playing' : 'serve'; },
      move(value) {
        if (step === 3) return;
        paddle = rail/2 + value * (width - rail);
        if (step !== 2) return;
        minPaddle = Math.min(minPaddle, paddle);
        maxPaddle = Math.max(maxPaddle, paddle);
        if (maxPaddle - minPaddle > 72) validate('Déplacement validé.');
      },
      aim(angle) {
        dx = Math.sin(angle);
        if (step === 3 && projectedPath(departure(paddle, floor, dx), width, floor, paddle, rail, [target]).target) {
          validate('Cible acquise.');
        }
      },
      charge(value) {
        charge = value;
        if (step === 4 && value >= .34) validate('Trajectoire verrouillée.', 170);
      },
      launch(force) {
        if (step < 5 || paused) return;
        ball = { ...departure(paddle, floor, dx), speed: 184 + 80*force };
        if (step === 5) validate('Tir validé.');
        else feedback.textContent = 'Sphère lancée.';
      },
      catch() {
        catchReady = true;
        if (step === 6) validate('Capture armée.');
        else feedback.textContent = 'Capture armée pour le prochain retour.';
      },
      fever() {
        fever = performance.now() + 1800;
        if (step === 7) validate('FEVER activé.');
        else feedback.textContent = 'FEVER activé dans le simulateur.';
      },
      pause() {
        if (step === 8) validate('Pause validée.');
        if (step === 9) {
          paused = !paused;
          feedback.textContent = paused ? 'Simulateur en pause.' : 'Simulateur repris.';
        }
      },
      power() { return ''; }
    };
  }

  function createNeural(dialog, listen, game) {
    const find = name => dialog.querySelector(name);
    const panel = find('.cs-neural');
    const toggle = find('.cs-neural-toggle');
    const video = find('.cs-neural-video');
    const overlay = find('.cs-neural-overlay');
    const pen = overlay.getContext('2d');
    const message = find('.cs-neural-state');
    const tip = find('.cs-neural-tip');
    const sample = find('.cs-neural-sample');
    const resetCalibration = find('.cs-neural-calibrate');
    const hand = find('.cs-neural-hand');
    const sensitivity = find('.cs-neural-sensitivity');
    const quality = find('.cs-neural-quality');
    const energy = find('.cs-neural-energy');
    const actions = find('.cs-neural-actions');
    const cameraView = find('.cs-neural-camera');
    const guide = createGuide(dialog);
    const playButton = find('.cs-guide-play');
    const freeButton = find('.cs-guide-free');
    const skipButton = find('.cs-guide-skip');
    const guideNav = find('.cs-guide-nav');
    const replay = find('.cs-guide-replay');
    const recognition = find('.cs-neural-recognition');
    const signal = find('.cs-neural-signal');
    const names = { open: 'Paume ouverte', aim: 'Index tendu', fist: 'Poing fermé',
      pinch: 'Pincement', fever: 'Geste en V', pause: 'Deux paumes', neutral: 'En attente' };
    const packageRoot = 'https://cdn.jsdelivr.net/npm/@mediapipe/tasks-vision@0.10.21';
    const modelAssetPath = 'https://storage.googleapis.com/mediapipe-models/hand_landmarker/hand_landmarker/float16/1/hand_landmarker.task';
    let stream, model, load, generation = 0, active = false;
    let stage = 'off', lastVideo = -1, nextFrame = 0, lastSeen = 0, firstSeen = 0;
    let current, filtered, left, right, calibration = 'left', stickyHand;
    let candidate = 'neutral', since = 0, stable = 'neutral', closedAt = 0, blockedUntil = 0;
    let cameraFrame = 0, releaseWindow = 0, aimAngle, shortened = false;
    const trackedGame = () => stage === 'training' ? guide : game;

    function readout(node, value) {
      if (node.textContent !== value) node.textContent = value;
    }

    function enterTraining(index) {
      stage = 'training';
      panel.dataset.csGuide = 'true';
      guide.setStep(index);
      guide.show(true);
      guideNav.hidden = false;
      playButton.hidden = false;
      playButton.textContent = ['intro', 'countdown'].includes(game.state()) ? 'Commencer à jouer' : 'Revenir à la partie';
      skipButton.hidden = true;
      sample.hidden = true;
      candidate = stable = 'neutral';
      aimAngle = undefined;
      blockedUntil = performance.now() + 500;
      display('CALIBRATION TERMINÉE', 'Essaie les gestes ou commence à jouer.');
    }

    function startGame() {
      if (stage !== 'training') return;
      releaseCharge();
      stage = 'tracking';
      delete panel.dataset.csGuide;
      guide.show(false);
      guideNav.hidden = true;
      candidate = stable = 'neutral';
      aimAngle = undefined;
      blockedUntil = performance.now() + 350;
      game.ready();
      display('Contrôle Neural actif', 'Index pour viser, poing pour charger, paume pour lancer.');
      toggle.focus({ preventScroll: true });
    }

    function display(label, advice) {
      if (message.textContent !== label) message.textContent = label;
      if (tip.textContent !== advice) tip.textContent = advice;
    }

    function releaseCharge() {
      closedAt = releaseWindow = 0;
      energy.value = 0;
      game.charge(0);
      guide.charge(0);
    }

    function stop(error = '') {
      generation++;
      active = false;
      stage = 'off';
      cancelAnimationFrame(cameraFrame);
      stream?.getTracks().forEach(track => track.stop());
      stream = undefined;
      video.pause();
      video.srcObject = null;
      model?.close();
      model = undefined;
      releaseCharge();
      toggle.setAttribute('aria-pressed', 'false');
      toggle.textContent = 'Neural';
      panel.hidden = !error;
      delete panel.dataset.csTracking;
      delete panel.dataset.csGuide;
      guide.show(false);
      guideNav.hidden = true;
      cameraView.hidden = actions.hidden = Boolean(error);
      if (error) display('Mode classique rétabli', error);
    }

    function calibrate(onlyBounds = false) {
      shortened = onlyBounds;
      stage = 'calibration';
      panel.dataset.csGuide = 'true';
      guide.setStep(0);
      guide.show(true);
      guideNav.hidden = false;
      playButton.hidden = freeButton.hidden = true;
      skipButton.hidden = false;
      replay.disabled = false;
      aimAngle = undefined;
      panel.dataset.csTracking = 'calibration';
      calibration = 'left';
      filtered = left = right = current = stickyHand = undefined;
      firstSeen = 0;
      sample.hidden = false;
      sample.disabled = true;
      sample.textContent = 'Mémoriser la gauche';
      releaseCharge();
      display('RECHERCHE DE LA SIGNATURE GESTUELLE', 'Montrez votre paume, doigts visibles, face à la caméra.');
    }

    async function start() {
      const token = ++generation;
      active = true;
      stage = 'loading';
      panel.hidden = false;
      sample.hidden = true;
      sample.disabled = true;
      resetCalibration.disabled = replay.disabled = true;
      guideNav.hidden = true;
      cameraView.hidden = actions.hidden = false;
      quality.value = 0;
      toggle.textContent = 'Classique';
      toggle.setAttribute('aria-pressed', 'true');
      display('INITIALISATION DE L’INTERFACE NEURALE', 'Autorisez la webcam. Seule la vidéo est demandée.');
      try {
        if (!navigator.mediaDevices?.getUserMedia) throw new Error('insecure');
        const capture = await navigator.mediaDevices.getUserMedia({
          audio: false, video: { width: { ideal: 640 }, height: { ideal: 480 }, facingMode: 'user' }
        });
        if (token !== generation) {
          capture.getTracks().forEach(track => track.stop());
          return;
        }
        stream = capture;
        for (const track of capture.getVideoTracks()) {
          track.addEventListener('ended', () => {
            if (token === generation) stop('Le flux vidéo a été interrompu.');
          }, { once: true });
        }
        video.srcObject = capture;
        await video.play();
        if (token !== generation) return;
        display('CAPTEUR OPTIQUE ACTIVÉ', 'Chargement du détecteur embarqué. Les images restent sur cet appareil.');
        load ||= import(/* @vite-ignore */ `${packageRoot}/vision_bundle.mjs`).catch(error => {
          load = undefined;
          throw error;
        });
        const { HandLandmarker, FilesetResolver } = await load;
        if (token !== generation) return;
        const files = await FilesetResolver.forVisionTasks(`${packageRoot}/wasm`);
        if (token !== generation) return;
        const detector = await HandLandmarker.createFromOptions(files, {
          baseOptions: { modelAssetPath, delegate: 'CPU' },
          runningMode: 'VIDEO', numHands: 2,
          minHandDetectionConfidence: .55, minHandPresenceConfidence: .55,
          minTrackingConfidence: .6
        });
        if (token !== generation) {
          detector.close();
          return;
        }
        model = detector;
        lastVideo = -1;
        nextFrame = 0;
        lastSeen = performance.now();
        resetCalibration.disabled = false;
        calibrate();
        cameraFrame = requestAnimationFrame(loop);
      } catch (error) {
        if (token !== generation) return;
        stop(error.message === 'insecure' ? 'Ouvrez le musée en HTTPS ou sur localhost.' :
          error.name === 'NotAllowedError' ? 'L’autorisation de la caméra a été refusée.' :
          error.name === 'NotFoundError' ? 'Aucune caméra disponible.' :
          'Caméra ou détecteur indisponible. Vérifiez la caméra et l’accès à Internet.');
      }
    }

    function drawHand(found) {
      if (!pen) return;
      const cw = video.videoWidth || 320;
      const ch = video.videoHeight || 240;
      if (overlay.width !== cw || overlay.height !== ch) {
        overlay.width = cw;
        overlay.height = ch;
      }
      pen.clearRect(0, 0, cw, ch);
      if (!found) return;
      const { points } = found;
      pen.strokeStyle = '#7cefff';
      pen.lineWidth = Math.max(2, cw / 175);
      for (const chain of [[0, 1, 2, 3, 4], [0, 5, 6, 7, 8], [5, 9, 10, 11, 12],
        [9, 13, 14, 15, 16], [13, 17, 18, 19, 20], [17, 0]]) {
        pen.beginPath();
        chain.forEach((index, i) => pen[i ? 'lineTo' : 'moveTo'](points[index].x * cw, points[index].y * ch));
        pen.stroke();
      }
    }

    function choose(result) {
      const hands = result.landmarks.map((points, i) => ({
        ...readHand(points),
        side: result.handedness?.[i]?.[0]?.categoryName
      }));
      let found;
      if (hand.value === 'auto') {
        found = hands.find(item => stickyHand && item.side === stickyHand);
        if (!stickyHand || performance.now() - lastSeen > 900) {
          found = hands.reduce((best, item) => !best || item.size > best.size ? item : best, undefined);
        }
      } else {
        found = hands.find(item => item.side === hand.value);
      }
      return { found, twoOpen: hands.length === 2 && hands.every(item => item.gesture === 'open') };
    }

    function updateGesture(found, twoOpen, now) {
      const gesture = twoOpen ? 'pause' : found.gesture;
      const controls = trackedGame();
      readout(recognition, names[gesture]);
      if (gesture !== candidate) {
        candidate = gesture;
        since = now;
      }
      const entered = gesture !== stable && now - since >= (gesture === 'pause' ? 1000 : 125);
      if (entered) stable = gesture;
      const mode = controls.state();
      if (entered && stable === 'pause') {
        releaseCharge();
        controls.pause();
        return;
      }
      if (mode === 'serve') {
        if (gesture === 'aim' && !closedAt && Number.isFinite(found.angle)) {
          const desired = clamp(found.angle, -1.02, 1.02);
          const delta = aimAngle === undefined ? 0 : desired - aimAngle;
          if (aimAngle === undefined) aimAngle = desired;
          else if (Math.abs(delta) > .013) aimAngle += delta * (Math.abs(delta) > .19 ? .67 : .39);
          controls.aim(aimAngle);
        }
        if (entered && stable === 'fist') closedAt = now;
        if (closedAt && gesture === 'neutral') releaseWindow ||= now;
        else releaseWindow = 0;
        if (releaseWindow && now - releaseWindow > 280) releaseCharge();
        if (closedAt) {
          const value = clamp((now - closedAt) / 1050, 0, 1);
          controls.charge(value);
          energy.value = value;
          if (entered && stable === 'open') {
            if (now - closedAt >= 225) {
              blockedUntil = now + 430;
              controls.launch(value);
            }
            releaseCharge();
          } else if (entered && !['fist', 'open', 'neutral'].includes(stable)) {
            releaseCharge();
          }
        }
      } else {
        releaseCharge();
        if (mode === 'playing' && entered && stable === 'pinch') controls.catch();
        if (mode === 'playing' && entered && stable === 'fever') controls.fever();
      }
      if (stable === 'open' && gesture === 'open' && !closedAt && now >= blockedUntil &&
          (mode === 'serve' || mode === 'playing')) {
        const mapped = (filtered - left) / (right - left);
        controls.move(clamp(.5 + (mapped - .5) * Number(sensitivity.value), 0, 1));
      }
      if (stage === 'training') {
        display(closedAt ? 'Trajectoire verrouillée' : 'Simulateur prêt',
          closedAt ? 'Maintiens le poing, puis ouvre la paume pour tirer.' : 'La partie reste en attente.');
        return;
      }
      const power = controls.power();
      display(closedAt ? 'Trajectoire verrouillée' : gesture === 'aim' && mode === 'serve' ? 'Visée' :
        mode === 'paused' ? 'Pause' : mode === 'finished' ? 'Fin de partie' :
        mode === 'serve' ? 'Balle disponible' : gesture === 'pause' ? 'Pause gestuelle…' : 'Suivi actif',
        power);
    }

    function loop(now) {
      if (!active || !model) return;
      guide.draw(now);
      if (!document.hidden && now >= nextFrame && video.readyState >= 2 && video.currentTime !== lastVideo) {
        const began = performance.now();
        lastVideo = video.currentTime;
        try {
          const { found, twoOpen } = choose(model.detectForVideo(video, now));
          current = found;
          drawHand(found);
          const decent = found && found.size >= .075 && found.size <= .58 && found.x > .035 && found.x < .965;
          quality.value = decent ? 1 : found ? .48 : 0;
          readout(signal, decent ? 'Bon' : found ? 'Moyen' : 'Perdu');
          const inZone = calibration === 'left' ? found?.x < .48 : found?.x > .52 && found.x - left >= .14;
          sample.disabled = !decent || !inZone || found.gesture !== 'open';
          if (stage === 'calibration') guide.calibrationReady(!sample.disabled);
          if (decent) {
            lastSeen = now;
            stickyHand = found.side;
            const delta = filtered === undefined ? 0 : found.x - filtered;
            filtered = filtered === undefined ? found.x : filtered + (Math.abs(delta) > .006 ? delta * .38 : 0);
            if (stage === 'calibration') {
              readout(recognition, names[found.gesture]);
              firstSeen ||= now;
              display(now - firstSeen < 500 ? 'MAIN DÉTECTÉE' : 'Calibration de l’amplitude',
                calibration === 'left' ? 'Déplacez la paume à votre gauche et mémorisez cette borne.' :
                  'Déplacez la paume vers votre droite et mémorisez cette borne.');
            } else if (now >= blockedUntil) {
              updateGesture(found, twoOpen, now);
            }
          } else {
            readout(recognition, 'En attente');
            candidate = stable = 'neutral';
            firstSeen = 0;
            releaseCharge();
            const advice = found ? 'Gardez la main entière dans le cadre, à distance confortable.' :
              'Éclairez la main de face, évitez le contre-jour et vérifiez le choix gauche/droite.';
            display(stage === 'calibration' ? 'RECHERCHE DE LA SIGNATURE GESTUELLE' : 'Main perdue', advice);
          }
        } catch {
          stop('Le suivi a été interrompu. Le clavier, la souris et le tactile reprennent le contrôle.');
          return;
        }
        nextFrame = now + Math.max(43, (performance.now() - began) * 2.4);
      }
      if (stage === 'tracking' || stage === 'training') {
        panel.dataset.csTracking = now - lastSeen > 650 ? 'lost' : 'tracking';
      }
      cameraFrame = requestAnimationFrame(loop);
    }

    listen(toggle, 'click', () => active ? stop() : start());
    listen(resetCalibration, 'click', () => { if (model) calibrate(true); });
    listen(replay, 'click', () => { if (model) calibrate(); });
    listen(playButton, 'click', startGame);
    listen(freeButton, 'click', () => {
      releaseCharge();
      guide.setStep(9);
      candidate = stable = 'neutral';
    });
    listen(skipButton, 'click', () => {
      left = .23;
      right = .77;
      enterTraining(9);
      playButton.focus();
    });
    listen(find('.cs-guide-optional'), 'click', () => guide.setStep(9));
    listen(hand, 'change', () => { if (model) calibrate(); });
    listen(sample, 'click', () => {
      if (!current || sample.disabled || stage !== 'calibration') return;
      if (calibration === 'left') {
        left = current.x;
        calibration = 'right';
        guide.setStep(1);
        sample.textContent = 'Mémoriser la droite';
        return;
      }
      right = current.x;
      enterTraining(shortened ? 9 : 2);
      playButton.focus();
    });
    return {
      get active() { return active; },
      get locked() { return closedAt > 0 && stage === 'tracking'; },
      get studying() { return active && stage !== 'tracking'; },
      get blocked() { return active && (stage !== 'tracking' || performance.now() - lastSeen > 650); },
      reset() { releaseCharge(); stable = candidate = 'neutral'; },
      stop
    };
  }

  function createSession(stops, chrono) {
    const chronoRanges = new Map(), recovered = new Set(), completedTitles = new Set();
    let bestCombo = 0, chronoStarted = false, arrivalUntil = 0, clockNow = 0;
    let aimPreview, aimPreviewAt = 0, nextFeverNote = 0, chronoNeedsTargets = true;
    const rail = stops.length ? { index: 0, elapsed: 0, transit: 0 } : null;
    const crossingDuration = 1.25;
    const activeStop = () => rail ? stops[rail.index] : null;
    const stopName = (index = rail.index) => stops[index].dataset.csStop || `Étape ${index + 1}`;
    const stopDuration = () => {
      const explicit = Number(activeStop().dataset.csDuration);
      return explicit > 0 ? clamp(explicit, 8, 90) : 25;
    };
    const opener = document.activeElement;
    const controller = new AbortController();
    const listen = (node, event, handler, options) =>
      node.addEventListener(event, handler, { ...options, signal: controller.signal });
    const motion = matchMedia('(prefers-reduced-motion: reduce)');
    const dialog = document.createElement('dialog');
    dialog.className = chrono ? 'cs-game cs-chrono-game' : 'cs-game';
    dialog.setAttribute('aria-label', 'Casse-site · Restauration des archives');
    dialog.innerHTML = `
      <canvas class="cs-field" aria-hidden="true"></canvas>
      <canvas class="cs-space" aria-hidden="true"></canvas>
      <div class="cs-scan" aria-hidden="true"></div>
      <div class="cs-lens" aria-hidden="true" hidden></div>
      <div class="cs-hud">
        <div class="cs-readout">
          <span class="cs-hud-name">Anomalie 2046</span>
          <div class="cs-metrics" aria-live="off"></div>
          <progress class="cs-progress" aria-label="Progression des archives" value="0" max="1"></progress>
          <div class="cs-rail-readout" hidden>
            <span class="cs-rail-period"></span><strong class="cs-rail-clock"></strong>
          </div>
        </div>
        <div class="cs-actions">
          <button type="button" class="cs-neural-toggle" aria-pressed="false" aria-controls="cs-neural-panel">Neural</button>
          <button type="button" class="cs-recall" aria-keyshortcuts="R" disabled>Rappel 0/6</button>
          <button type="button" class="cs-pause" aria-keyshortcuts="P">Pause</button>
          <button type="button" class="cs-sound" aria-pressed="false">Son</button>
          <button type="button" class="cs-quit">Quitter</button>
        </div>
      </div>
      <aside class="cs-neural" id="cs-neural-panel" aria-label="Interface neurale expérimentale" hidden>
        <div class="cs-neural-camera" aria-hidden="true">
          <video class="cs-neural-video" autoplay muted playsinline></video>
          <canvas class="cs-neural-overlay"></canvas>
        </div>
        <strong class="cs-neural-state" role="status"></strong>
        <p class="cs-neural-tip"></p>
        <section class="cs-neural-guide" aria-label="Tutoriel IRIS" hidden>
          <div class="cs-guide-step"></div>
          <h3></h3>
          <p class="cs-guide-detail"></p>
          <canvas width="300" height="140" aria-label="Démonstration et piste de simulation"></canvas>
          <p class="cs-guide-feedback" role="status"></p>
          <button type="button" class="cs-guide-optional" hidden>Passer la pause</button>
        </section>
        <div class="cs-neural-actions">
          <label>Signal <span class="cs-neural-signal">En attente</span><meter class="cs-neural-quality" min="0" max="1" value="0"></meter></label>
          <label>Charge du tir <progress class="cs-neural-energy" max="1" value="0"></progress></label>
          <label>Main <select class="cs-neural-hand"><option value="auto">Auto</option><option value="Left">Gauche</option><option value="Right">Droite</option></select></label>
          <label>Sensibilité <input class="cs-neural-sensitivity" type="range" min=".65" max="1.75" step=".05" value="1"></label>
          <button type="button" class="cs-neural-sample" hidden></button>
          <button type="button" class="cs-neural-calibrate">Recalibrer</button>
          <button type="button" class="cs-guide-replay">Relancer le tutoriel</button>
          <span class="cs-guide-recognition">Geste · <span class="cs-neural-recognition">En attente</span></span>
        </div>
        <div class="cs-guide-nav" hidden>
          <button type="button" class="cs-guide-skip">Passer le tutoriel</button>
          <button type="button" class="cs-guide-play">Commencer à jouer</button>
          <button type="button" class="cs-guide-free">Entraînement libre</button>
        </div>
      </aside>
      <p class="cs-rail-transfer" role="status" hidden></p>
      <p class="cs-discovery" role="status"></p>
      <p class="cs-serve" hidden>Espace, clic ou toucher pour relancer</p>
      <div class="cs-panel">
        <p class="cs-kicker">Anomalie 2046</p>
        <div class="cs-count" aria-hidden="true" hidden></div>
        <h2 tabindex="-1"></h2>
        <p class="cs-instructions"></p>
        <button type="button" class="cs-continue"></button>
        <button type="button" class="cs-neural-start" hidden>Mode Neural · Webcam</button>
        <button type="button" class="cs-skip" hidden>Passer l’intro</button>
        <button type="button" class="cs-restart">Recommencer</button>
        <details class="cs-log" hidden>
          <summary>Archives retrouvées</summary>
          <ul></ul>
        </details>
      </div>
      <p class="cs-status" role="status"></p>`;
    chrono?.mount(dialog);
    const find = (name) => dialog.querySelector(name);
    const canvas = find('.cs-field');
    const space = find('.cs-space');
    const lens = find('.cs-lens');
    let renderer;
    const ctx = canvas.getContext('2d');
    if (!ctx) throw new Error('Canvas 2D indisponible.');
    const panel = find('.cs-panel');
    const title = find('h2');
    const instructions = find('.cs-instructions');
    const primary = find('.cs-continue');
    const pause = find('.cs-pause');
    const sound = find('.cs-sound');
    const metrics = find('.cs-metrics');
    const progress = find('.cs-progress');
    const railReadout = find('.cs-rail-readout');
    const railPeriod = find('.cs-rail-period');
    const railClock = find('.cs-rail-clock');
    const transfer = find('.cs-rail-transfer');
    railReadout.hidden = !rail;
    if (rail) progress.setAttribute('aria-label', 'Progression du rail temporel');
    dialog.classList.toggle('cs-rail-game', Boolean(rail));
    const recall = find('.cs-recall');
    const count = find('.cs-count');
    const skip = find('.cs-skip');
    const neuralStart = find('.cs-neural-start');
    const log = find('.cs-log');
    const logEntries = log.querySelector('ul');
    const glyphMap = document.createElement('canvas');
    glyphMap.width = glyphMap.height = 24;
    const glyphContext = glyphMap.getContext('2d', { willReadFrequently: true });
    const discovery = find('.cs-discovery');
    const serveHint = find('.cs-serve');
    const status = find('.cs-status');
    const keys = new Set();
    const destroyed = new Map();
    const progressiveText = !chrono && !rail;
    const stagedText = new Set();
    const shownText = new Set();
    const waitingText = new Map();
    let nextTextAt = 0;

    const revealed = new Set();
    const highlight = new Highlight();
    const root = document.documentElement;
    let width, height, floor, scale, targets, paddle, balls, particles, drops;
    let score, lives, hits, combo, comboUntil, time, powers, state, resumeState;
    let debris = [];
    let waves = [];
    let charge = 0;
    let introTime = 0;
    let countdown = 0;
    let sceneTime = 0;
    let launchDx = 0.43;
    let neuralCharge = 0, catchUntil = 0, feverCharge = 0, feverUntil = 0, feverCooldown = 0;
    let lastChargeTone = 0, launchFlashUntil = 0;
    const chargeLimit = 6;
    const recallReady = 'Rappel temporel chargé. Appuyez sur R pour ramener la sphère.';
    let frame = 0;
    let previous = 0;
    let muted = false;
    let audio;
    let ambience;
    let discoveryUntil = 0;
    let closeRequested = false;

    function tone(frequency, duration = 0.075, type = 'sine', volume = 0.055) {
      if (muted || audio?.state !== 'running') return;
      const oscillator = audio.createOscillator();
      const gain = audio.createGain();
      const now = audio.currentTime;
      oscillator.type = type;
      oscillator.frequency.setValueAtTime(frequency, now);
      oscillator.frequency.exponentialRampToValueAtTime(frequency * 0.65, now + duration);
      gain.gain.setValueAtTime(volume, now);
      gain.gain.exponentialRampToValueAtTime(0.001, now + duration);
      oscillator.connect(gain).connect(audio.destination);
      oscillator.start(now);
      oscillator.stop(now + duration);
    }

    function unlockAudio() {
      if (muted) return;
      const Audio = window.AudioContext || window.webkitAudioContext;
      try {
        if (!Audio) return;
        audio ||= new Audio();
        if (!ambience) {
          const carrier = audio.createOscillator();
          const overtone = audio.createOscillator();
          ambience = audio.createGain();
          carrier.frequency.value = 49;
          overtone.frequency.value = 73.4;
          ambience.gain.value = 0;
          carrier.connect(ambience);
          overtone.connect(ambience);
          ambience.connect(audio.destination);
          carrier.start();
          overtone.start();
        }
        audio.resume().catch(() => {});
        mixAmbience();

      } catch {
        // Audio is optional, including on devices with restricted playback.
      }
    }

    function mixAmbience() {
      if (!ambience) return;
      const audible = !muted && (state === 'playing' || state === 'countdown');
      ambience.gain.setTargetAtTime(audible ? 0.018 : 0, audio.currentTime, 0.14);
    }

    function refreshHud() {
      if (chrono) {
        const view = `Score ${french.format(score)} · ${lives ? `Vies ${lives}/3` : 'Secours · ½'}` + (combo > 1 ? ` · ×${combo}` : '');
        if (metrics.textContent !== view) metrics.textContent = view;
        chrono.hud(feverCharge, feverUntil > time, time < feverCooldown, charge);
        recall.disabled = state !== 'playing' || charge < chargeLimit;
        return;
      }
      const active = bonuses.filter(({ type }) => powers[type] > time);
      const message = `Score ${french.format(score)} · Vies ${lives}/3 · Cibles ${targets.length}` +
        (combo > 1 ? ` · Combo ×${combo}` : '') +
        (active.length ? ` · ${active.map(({ label }) => label).join(' · ')}` : '');
      const readout = message + (hits ? rail ? ` · Fragments ${hits}` : ` · Mémoire ${hits}/${hits + targets.length}` : '');
      if (rail) {
        const period = `${rail.index + 1}/${stops.length} · ${stopName()}`;
        const clock = `${Math.ceil(Math.max(0, stopDuration() - rail.elapsed))} s`;
        if (railPeriod.textContent !== period) railPeriod.textContent = period;
        if (railClock.textContent !== clock) railClock.textContent = clock;
      }
      if (metrics.textContent !== readout) metrics.textContent = readout;
      progress.max = rail ? stops.length : Math.max(1, hits + targets.length);
      progress.value = rail ? rail.index + Math.min(1, rail.elapsed / stopDuration()) : hits;
      recall.disabled = state !== 'playing' || charge < chargeLimit;
      const label = charge === chargeLimit ? 'Rappel prêt' : `Rappel ${charge}/${chargeLimit}`;
      if (recall.textContent !== label) recall.textContent = label;
      recall.title = 'R · Ramener les sphères sur le dispositif';
    }

    function showPanel(next, heading, detail, action) {
      state = next;
      mixAmbience();
      keys.clear();
      panel.hidden = false;
      transfer.hidden = true;
      serveHint.hidden = true;
      dialog.dataset.csPhase = next;
      count.hidden = next !== 'countdown';
      skip.hidden = next !== 'intro' && next !== 'countdown';
      neuralStart.hidden = next !== 'intro' || (!chrono && !targets.length);
      skip.textContent = next === 'countdown' ? 'Lancer maintenant' : 'Passer l’intro';
      log.hidden = !revealed.size || (next !== 'paused' && next !== 'finished');
      log.open = false;
      title.textContent = heading;
      instructions.textContent = detail;
      primary.textContent = action;
      primary.hidden = !action;
      find('.cs-restart').hidden = next === 'intro' || next === 'countdown';
      pause.disabled = next !== 'paused';
      pause.textContent = next === 'paused' ? 'Reprendre' : 'Pause';
      (action ? primary : title).focus();
    }

    function restoreTargets() {
      for (const element of destroyed.keys()) element.classList.remove(hiddenClass);
      destroyed.clear();
      highlight.clear();
    }

    function revealText() {
      const first = waitingText.keys().next();
      if (first.done) return;
      const element = first.value;
      element.classList.remove('cs-prime-text-waiting');
      shownText.add(element);
      targets.push(...waitingText.get(element));
      waitingText.delete(element);
      nextTextAt = time + 4;
      aimPreview = undefined;
    }

    function stageText() {
      waitingText.clear();
      targets = targets.filter(target => {
        const { element } = target;
        if (!element.textContent.trim() || shownText.has(element)) return true;
        if (!waitingText.has(element)) {
          waitingText.set(element, []);
          stagedText.add(element);
          element.classList.add('cs-prime-text', 'cs-prime-text-waiting');
        }
        waitingText.get(element).push(target);
        return false;
      });
      if (!shownText.size || !targets.length) revealText();
    }

    function clearTextStages() {
      for (const element of stagedText) {
        element.classList.remove('cs-prime-text', 'cs-prime-text-waiting');
      }
      stagedText.clear();
      shownText.clear();
      waitingText.clear();
      nextTextAt = 0;
    }

    function measure() {
      const oldWidth = width;
      const oldHeight = height;
      const bounds = dialog.getBoundingClientRect();
      width = bounds.width;
      height = bounds.height;
      floor = height - 31;
      scale = Math.min(devicePixelRatio || 1, chrono ? 1 : 2);
      canvas.width = Math.max(1, Math.round(width * scale));
      canvas.height = Math.max(1, Math.round(height * scale));
      const gpuScale = Math.min(scale, chrono?.renderScale || 2, Math.sqrt(2300000 / Math.max(1, width * height)));
      space.width = Math.max(1, Math.round(width * gpuScale));
      space.height = Math.max(1, Math.round(height * gpuScale));
      if (chrono) chronoNeedsTargets = true;
      else targets = collectTargets(width, height, floor, destroyed, activeStop() || document);
      if (chrono) targets ||= [];
      if (progressiveText) stageText();
      if (oldWidth && oldHeight) {
        paddle *= width / oldWidth;
        for (const ball of balls) {
          ball.x = clamp(ball.x * width / oldWidth, radius, width - radius);
          ball.y = clamp(ball.y * height / oldHeight, radius, floor - radius - 1);
          ball.trail = [];
        }
        particles.length = 0;
        debris.length = 0;
        waves.length = 0;
        drops.length = 0;
      } else {
        paddle = width / 2;
      }
      refreshHud();
    }

    function reset(animateIntro = false) {
      clearTextStages();
      restoreTargets();
      revealed.clear();
      chronoRanges.clear();
      recovered.clear();
      completedTitles.clear();
      bestCombo = 0;
      chronoStarted = false;
      arrivalUntil = nextFeverNote = 0;
      aimPreview = undefined;
      chrono?.reset();
      logEntries.replaceChildren();
      debris = [];
      waves = [];
      charge = 0;
      introTime = animateIntro && !motion.matches ? 0 : 2.8;
      dialog.classList.toggle('cs-disturbance', introTime === 0);
      countdown = 0;
      launchDx = 0.43;
      neuralCharge = catchUntil = feverCharge = feverUntil = feverCooldown = launchFlashUntil = 0;
      lastChargeTone = 0;
      neural.reset();
      score = hits = combo = comboUntil = time = discoveryUntil = 0;
      lives = 3;
      powers = { wide: 0, slow: 0, power: 0 };
      balls = [];
      particles = [];
      drops = [];
      discovery.textContent = status.textContent = '';
      if (rail) {
        rail.index = rail.elapsed = rail.transit = 0;
        activeStop().scrollIntoView({ block: 'start', behavior: 'instant' });
      }
      measure();
      paddle = width / 2;
      showPanel('intro', chrono || targets.length ? 'Anomalie temporelle détectée' : 'Zone sans anomalie',
        chrono || targets.length ? (introTime ? introInstructions : 'IRIS · Connexion aux archives du musée…') : emptyInstructions,
        chrono || targets.length ? 'Mode classique · Lancer' : 'Quitter');
      skip.hidden = !chrono && !targets.length;
    }

    const paddleWidth = () => Math.min(width * 0.75,
      clamp(width * 0.18, 82, 148) * (powers.wide > time ? 1.55 : 1));
    const speed = () => Math.min(780, clamp(height * 0.67, 270, 460) + hits * 8) *
      (powers.slow > time ? 0.65 : 1);
    function movePaddle(x) {
      const half = paddleWidth() / 2;
      paddle = clamp(x, half, width - half);
    }

    function play(launch = false, force = 0) {
      if (!chrono && !targets.length) {
        if (state === 'intro') close();
        else if (rail) nextStop();
        else end(true);
        return;
      }
      unlockAudio();
      state = launch ? 'playing' : resumeState;
      if (chrono) chronoStarted = true;
      mixAmbience();
      dialog.dataset.csPhase = state;
      dialog.classList.remove('cs-disturbance');
      serveHint.hidden = true;
      if (launch) balls.push({ ...departure(paddle, floor, launchDx), trail: [], impulse: force ? 1 + .42 * force : 1,
        boostUntil: time + 1.35 });
      panel.hidden = true;
      pause.disabled = false;
      pause.textContent = 'Pause';
      pause.focus({ preventScroll: true });
    }

    function togglePause() {
      if (state === 'paused') {
        if (resumeState === 'serve') ready();
        else if (resumeState === 'transit') transferMode();
        else play();
      } else if (state === 'playing' || state === 'serve' || state === 'transit') {
        resumeState = state;
        showPanel('paused', 'Restauration suspendue', 'La faille est stabilisée.', 'Reprendre');
      }
    }

    function ready() {
      state = 'serve';
      if (chrono) chronoStarted = true;
      mixAmbience();
      dialog.dataset.csPhase = state;
      dialog.classList.remove('cs-disturbance');
      serveHint.hidden = false;
      panel.hidden = true;
      transfer.hidden = true;
      pause.disabled = false;
      pause.textContent = 'Pause';
      serveHint.textContent = neural.active ? 'Index pour viser · poing pour charger · paume pour lancer' :
        'Espace, clic ou toucher pour relancer';
      status.textContent = chrono && !lives ? `Mode secours · score divisé par deux. ${serveHint.textContent}` :
        `${lives} vies restantes. ${serveHint.textContent}`;
      pause.focus({ preventScroll: true });
    }

    function transferMode() {
      state = 'transit';
      dialog.dataset.csPhase = state;
      panel.hidden = true;
      transfer.hidden = false;
      serveHint.hidden = true;
      pause.disabled = false;
      pause.textContent = 'Pause';
      mixAmbience();
    }

    function nextStop() {
      if (rail.index >= stops.length - 1) {
        end(true);
        return;
      }
      neural.reset();
      balls.length = 0;
      drops.length = 0;
      rail.transit = 0;
      transfer.textContent = `IRIS · Cap sur ${stopName(rail.index + 1)}`;
      transferMode();
      tone(330, .28, 'triangle', .025);
    }

    function moveRail(dt) {
      if (state === 'transit') {
        rail.transit += dt;
        if (rail.transit < (motion.matches ? .20 : crossingDuration)) return;
        rail.index++;
        rail.elapsed = rail.transit = 0;
        activeStop().scrollIntoView({ block: 'start', behavior: 'instant' });
        measure();
        paddle = width / 2;
        ready();
        if (!targets.length) nextStop();
      } else if (state === 'serve' && !targets.length) {
        nextStop();
      } else if (state === 'playing' && !neural.blocked) {
        rail.elapsed += dt;
        if (rail.elapsed >= stopDuration() || !targets.length) nextStop();
      }
    }

    function end(won) {
      tone(won ? 840 : 115, 0.35);
      if (rail && won) {
        rail.elapsed = stopDuration();
        showPanel('finished', `Terminus · ${stopName()}`,
          `IRIS · Voyage terminé. ${hits} fragments stabilisés · Score final ${french.format(score)}`, 'Quitter le jeu');
        return;
      }
      showPanel('finished', won ? 'Archives restaurées' : 'Archives fragmentées',
        `IRIS · ${won ? 'La faille est refermée.' : 'La faille reste ouverte.'} ${hits} fragments stabilisés · Score final ${french.format(score)}`, 'Quitter le jeu');
    }

    function beginCountdown() {
      if ((!chrono && !targets.length) || motion.matches) {
        play(true);
        return;
      }
      unlockAudio();
      dialog.classList.remove('cs-disturbance');
      countdown = 3;
      showPanel('countdown', 'Synchronisation', 'IRIS · Transfert du contrôle de la sphère.', '');
      count.textContent = '03';
      tone(440, 0.18, 'triangle');
      skip.focus();
    }

    function recallBalls() {
      if (state !== 'playing' || charge < chargeLimit || !balls.length) return;
      charge = 0;
      const lead = balls[0];
      if (!motion.matches) waves.push({ x: lead.x, y: lead.y, life: 0.42, span: 86, strong: true });
      balls.forEach((ball, index) => {
        ball.x = clamp(paddle + (index - (balls.length - 1) / 2) * 13, radius, width - radius);
        ball.y = floor - radius - 4;
        ball.vx = (index % 2 ? -1 : 1) * (0.32 + index * 0.12);
        ball.vy = -Math.sqrt(1 - ball.vx * ball.vx);
        ball.trail = [];
      });
      if (!motion.matches) waves.push({ x: paddle, y: floor - 12, life: 0.42, span: 125, strong: true });
      status.textContent = 'IRIS · Sphères ramenées au dispositif.';
      tone(720, 0.28, 'triangle');
      tone(360, 0.36, 'sine', 0.04);
      pause.focus({ preventScroll: true });
    }

    function physicalFragments(target, x, y, w, h, ball) {
      if (!renderer?.available || chrono?.renderGame3D === false || motion.matches) return;
      const name = target.element.dataset.csMaterial;
      const material = Object.hasOwn(materials, name)
        ? materials[name]
        : materials[target.segment ? 'energy' : target.element.matches('img, picture') ? 'glass' : 'stone'];
      const cells = [];
      if (target.segment && glyphContext) {
        // Rasterize the real grapheme into small extruded cells before sending them into depth.
        glyphContext.clearRect(0, 0, 24, 24);
        const fontFamily = getComputedStyle(target.range.startContainer.parentElement).fontFamily;
        glyphContext.font = `bold 20px ${fontFamily}`;
        glyphContext.textAlign = 'center';
        glyphContext.textBaseline = 'middle';
        glyphContext.fillText(target.segment, 12, 12, 22);
        const rgba = glyphContext.getImageData(0, 0, 24, 24).data;
        for (let row = 1; row < 24; row += 3) {
          for (let col = 1; col < 24; col += 3) {
            if (rgba[(row*24+col)*4+3] > 45) {
              cells.push([(col/24-.5)*Math.min(w,80), (row/24-.5)*Math.min(h,100)]);
            }
          }
        }
      }
      const glyph = cells.length > 0;
      if (!glyph) {
        for (let i=0; i<20; i++) {
          const ax = Math.min(w, 220) * (Math.random() - .5);
          const ay = Math.min(h, 150) * (Math.random() - .5);
          cells.push([ax, ay]);
        }
      }
      const fever = feverUntil > time;
      const spectrum = [[1,.45,.37],[.40,.89,1],[.80,.49,1],[1,.79,.38]];
      for (const [i,[ox,oy]] of cells.entries()) {
        const unit = glyph ? Math.max(1.7, Math.min(7, h/15)) : 3 + Math.random()*11;
        const vx = (Math.random()-.5)*185 + ox*2.9 + (ball.vx || 0)*80;
        const vy = (Math.random()-.6)*230 + oy*2 + (ball.vy || 0)*45;
        debris.push({
          shape: glyph || material.surface === 0 ? 'block' : 'shard',
          x: x+ox, y: y+oy, z: 0, vx, vy, vz: (Math.random()-.25)*(fever ? 275 : 165),
          rx: 0, ry: 0, spinX: (Math.random()-.5)*16, spinY: (Math.random()-.5)*16,
          sx: unit, sy: unit*(.6+Math.random()*.55), sz: material.depth,
          color: fever ? spectrum[i % spectrum.length] : material.shade,
          material: fever ? 3 : material.surface, gravity: material.gravity,
          life: .54 + Math.random()*.46
        });
      }
      if (debris.length > 128) debris.splice(0, debris.length-128);
    }

    function chargeNeural(value) {
      neuralCharge = value;
      const now = performance.now();
      if (value && now - lastChargeTone >= 135) {
        tone(155 + value * 480, .12, 'triangle', .025);
        lastChargeTone = now;
      }
    }

    function launchNeural(force) {
      if (state !== 'serve') return;
      play(true, force);
      launchFlashUntil = time + .22;
      if (!motion.matches) waves.push({ x: paddle, y: floor - 13, life: .42, span: 48 + force * 82, strong: true });
      tone(260 + force * 430, .23, 'triangle', .06);
    }

    const neural = createNeural(dialog, listen, {
      state: () => state,
      move: fraction => {
        const half = paddleWidth() / 2;
        movePaddle(half + fraction * (width - half * 2));
      },
      aim: angle => { if (Number.isFinite(angle)) launchDx = Math.sin(clamp(angle, -1.02, 1.02)); },
      charge: chargeNeural,
      launch: launchNeural,
      ready: () => { if (state === 'intro' || state === 'countdown') ready(); },
      pause: togglePause,
      catch() {
        if (charge < chargeLimit || catchUntil > time) return;
        charge = 0;
        catchUntil = time + 7;
        tone(530, .2, 'triangle');
      },
      fever() {
        if (feverCharge < 10 || time < feverCooldown) return;
        feverCharge = 0;
        feverUntil = time + 6;
        feverCooldown = time + 15;
        tone(920, .35, 'triangle');
        status.textContent = 'FEVER activé. Réactions en chaîne pendant six secondes.';
      },
      power() {
        const catchLabel = catchUntil > time ? 'Capture armée' : charge === chargeLimit ? 'Pincement prêt' : `Capture ${charge}/6`;
        const feverLabel = feverUntil > time ? 'FEVER actif' : time < feverCooldown ? 'FEVER · recharge' : `FEVER ${feverCharge}/10`;
        return `${catchLabel} · ${feverLabel}`;
      }
    });

    function shatter(target, ball) {
      const x = (target.left + target.right) / 2;
      const y = (target.top + target.bottom) / 2;
      const w = target.right - target.left;
      const h = target.bottom - target.top;
      if (particles.length > 260) particles.splice(0, particles.length - 260);
      physicalFragments(target, x, y, w, h, ball);
      const strong = powers.power > time || combo >= 4 || feverUntil > time;
      if (!motion.matches) {
        const impactX = Number.isFinite(ball.x) ? ball.x : x;
        waves.push({ x: impactX, y: ball.y, life: .42, span: strong ? 158 : 62, strong });
      }
      const count = motion.matches ? 3 : 16;
      for (let i = 0; i < count; i++) {
        const angle = Math.random() * Math.PI * 2;
        const velocity = 55 + Math.random() * 230;
        particles.push({
          x, y, vx: Math.cos(angle) * velocity, vy: Math.sin(angle) * velocity - 80,
          spin: (Math.random() - 0.5) * 12, life: 0.5 + Math.random() * 0.35,
          size: Math.min(17, 3 + Math.random() * Math.min(w, h) / 4),
          color: i % 3 ? '#ffb46f' : '#91ecff',
          glyph: (!renderer?.available || chrono?.renderGame3D === false) && !motion.matches && i < 6 && target.segment ? target : null,
          slice: i
        });
      }
      particles.push({ x, y, w, h, life: 0.24, ring: true, seed: Math.random() });
    }

    function hitTarget(target, ball, chain = true, impactBounds = target) {
      const { element, key, index, range } = target;
      if (!destroyed.has(element)) destroyed.set(element, new Map());
      const removed = destroyed.get(element);
      if (range) {
        if (!removed.has(key)) removed.set(key, new Set());
        removed.get(key).add(index);
        highlight.add(range);
        if (chrono) {
          if (!chronoRanges.has(element)) chronoRanges.set(element, []);
          chronoRanges.get(element).push(range);
          if (element.hasAttribute('data-cs-title') && !completedTitles.has(element.dataset.csTitle)) {
            const total = [...new Intl.Segmenter('fr').segment(element.textContent)]
              .filter(({ segment }) => segment.trim()).length;
            const broken = [...removed.values()].reduce((count, indexes) => count + indexes.size, 0);
            if (broken === total) completedTitles.add(element.dataset.csTitle);
          }
        }
      } else {
        removed.set(element, true);
        element.classList.add(hiddenClass);
      }
      targets.splice(targets.indexOf(target), 1);
      hits++;
      if (chrono && element.closest('[data-cs-archive]')) recovered.add(element.closest('[data-cs-archive]').dataset.csArchive);
      charge = Math.min(chargeLimit, charge + 1);
      if (time >= feverCooldown) feverCharge = Math.min(10, feverCharge + 1);
      if (charge === chargeLimit && recall.disabled && status.textContent !== recallReady) {
        status.textContent = recallReady;
      }
      combo = time < comboUntil ? Math.min(combo + 1, 8) : 1;
      comboUntil = time + 2.2;
      bestCombo = Math.max(bestCombo, combo);
      score += (range ? 100 : 350) * combo * (feverUntil > time ? 2 : 1) * (chrono && lives === 0 ? .5 : 1);
      tone(270 + combo * 55);
      if (!range) tone(90, 0.24, 'triangle', 0.055);
      if (combo >= 4) tone(510 + combo * 40, 0.13, 'triangle', 0.028);
      shatter(impactBounds === target ? target : { ...target, ...impactBounds }, ball);
      if (element.dataset.csReveal && !revealed.has(element)) {
        revealed.add(element);
        discovery.textContent = element.dataset.csReveal;
        const entry = document.createElement('li');
        entry.textContent = element.dataset.csReveal;
        logEntries.append(entry);
        discoveryUntil = time + 7;
      }
      if (hits % 4 === 0) {
        const bonus = bonuses[((hits / 4) - 1) % bonuses.length];
        drops.push({ ...bonus, x: (target.left + target.right) / 2, y: ball.y });
      }
      if (chain && feverUntil > time) {
        const x = (target.left + target.right) / 2;
        const y = (target.top + target.bottom) / 2;
        const nearby = targets.map(next => ({ next, distance: Math.hypot(
          (next.left + next.right) / 2 - x, (next.top + next.bottom) / 2 - y) }))
          .filter(item => item.distance < (rail ? 155 : 125))
          .sort((a, b) => a.distance - b.distance).slice(0, rail ? 3 : 2);
        for (const { next } of nearby) hitTarget(next, ball, false);
      }
      if (progressiveText && !targets.length && state !== 'finished') {
        revealText();
        if (!targets.length) end(true);
      }
    }

    function advance(ball, dt) {
      let elapsed = 0;
      for (let impact = 0; impact < 7 && dt > 0.00001 && state === 'playing'; impact++) {
        const velocity = speed() * (ball.boostUntil > time ? ball.impulse : 1);
        const dx = ball.vx * velocity * dt;
        const dy = ball.vy * velocity * dt;
        const best = nextContact(ball, dx, dy, width, floor, paddle, paddleWidth(), targets,
          chrono?.projectTarget, elapsed, dt);
        const fraction = Math.min(best.time, 1);
        ball.x += dx * fraction;
        ball.y += dy * fraction;
        if (!best.type) return;
        elapsed += dt * fraction;
        dt *= 1 - fraction;
        if (best.type === 'target') {
          hitTarget(best.target, ball, true, chrono?.projectTarget(best.target, elapsed) || best.target);
          if (powers.power > time) continue;
        }
        if (best.type === 'paddle') {
          if (catchUntil > time && balls.length === 1) {
            catchUntil = 0;
            balls.length = 0;
            ready();
            tone(410, .2, 'triangle');
            return;
          }
          const angle = clamp((ball.x - paddle) / (paddleWidth() / 2), -1, 1) * 1.16;
          ball.vx = Math.sin(angle);
          ball.vy = -Math.cos(angle);
          tone(190);
        } else {
          if (best.nx) ball.vx *= -1;
          if (best.ny) ball.vy *= -1;
        }
        ball.x += best.nx * 0.04;
        ball.y += best.ny * 0.04;
      }
    }

    function update(dt) {
      const direction = Number(keys.has('ArrowRight')) - Number(keys.has('ArrowLeft'));
      if (direction && !neural.active) {
        movePaddle(paddle + direction * Math.max(470, width * 0.7) * dt);
        if (state === 'serve' && !neural.active) launchDx = direction * 0.43;
      }
      if (state === 'serve' && chrono && chronoStarted) time += dt;
      if (state !== 'playing') return;
      time += dt;
      if (waitingText.size && time >= nextTextAt) revealText();
      movePaddle(paddle);
      if (time >= comboUntil) combo = 0;
      if (time >= discoveryUntil && discovery.textContent) discovery.textContent = '';
      for (const ball of balls) {
        ball.trail.push({ x: ball.x, y: ball.y });
        if (ball.trail.length > 12) ball.trail.shift();
        advance(ball, dt);
      }
      if (state !== 'playing') return;
      balls = balls.filter(({ y }) => y < height + radius);
      drops = drops.filter((drop) => {
        drop.y += dt * 138;
        if (drop.y < floor - 11) return true;
        if (Math.abs(drop.x - paddle) > paddleWidth() / 2 + 11) return false;
        tone(610, 0.2);
        status.textContent = drop.label;
        if (drop.type === 'multi' && balls.length) {
          const ball = balls[0];
          for (const vx of [-0.62, 0.62].slice(0, Math.max(0, 5 - balls.length))) {
            balls.push({ x: ball.x, y: ball.y, vx, vy: -Math.sqrt(1 - vx * vx), trail: [] });
          }
        } else if (drop.type !== 'multi') {
          powers[drop.type] = time + 10;
        }
        return false;
      });
      if (!balls.length) {
        lives = Math.max(0, lives - 1);
        combo = comboUntil = 0;
        drops.length = 0;
        tone(105, 0.21);
        if (lives || chrono) ready();
        else end(false);
      }
    }

    function paint(dt) {
      ctx.setTransform(scale, 0, 0, scale, 0, 0);
      ctx.clearRect(0, 0, width, height);
      const railWidth = paddleWidth();
      const fever = feverUntil > time;
      const energy = powers.power > time || neuralCharge > .6 || launchFlashUntil > time;
      const isServing = state === 'serve' || state === 'intro' || state === 'countdown';
      const arrival = state === 'intro' && targets.length
        ? clamp((introTime - .5) / .95, 0, 1) : 1;
      const visibleBalls = isServing
        ? [{ x: paddle, y: floor - radius - 4, trail: [] }]
        : balls;

      for (const piece of debris) {
        piece.life -= dt;
        piece.x += piece.vx * dt;
        piece.y += piece.vy * dt;
        piece.z += piece.vz * dt;
        piece.vz -= piece.z * 5 * dt;
        piece.vy += piece.gravity * dt;
        piece.rx += piece.spinX * dt;
        piece.ry += piece.spinY * dt;
        if (piece.y >= floor && piece.vy > 0) {
          piece.y = floor;
          piece.vy *= -.29;
          piece.vx *= .70;
        }
      }
      debris = debris.filter(piece => piece.life > 0);
      const renderInDepth = renderer?.available && chrono?.renderGame3D !== false;
      if (chrono) space.hidden = !renderInDepth;
      if (renderInDepth) {
        renderer.paint(width, height, sceneTime, paddle, railWidth, floor, visibleBalls, debris,
          energy, arrival, motion.matches, fever);
      }
      if (arrival > 0) {
        // Contact shadow and additive light remain inside the playfield.
        ctx.save();
        ctx.globalAlpha = arrival;
        ctx.fillStyle = '#020614b0';
        ctx.beginPath();
        ctx.ellipse(paddle + 3, floor + 11, railWidth * .53, 5, 0, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = '#0106124a';
        ctx.beginPath();
        for (const piece of debris) {
          if (piece.y < floor - 90) continue;
          const shadowX = piece.x - piece.z * .16;
          const shadowWidth = Math.max(1, piece.sx * (1-(floor-piece.y)/105));
          ctx.moveTo(shadowX + shadowWidth, floor + 11);
          ctx.ellipse(shadowX, floor + 11, shadowWidth, Math.max(1, shadowWidth*.21), 0, 0, Math.PI*2);
        }
        ctx.fill();
        ctx.shadowColor = '#49d9ff';
        ctx.shadowBlur = 17;
        ctx.fillStyle = renderInDepth ? '#35c4f478' : '#b3f4ff';
        ctx.beginPath();
        ctx.roundRect(paddle - railWidth / 2, floor, railWidth, 8, 4);
        ctx.fill();
        ctx.restore();
      }
      if (state === 'serve' && panel.hidden && (!neural.active || !neural.blocked)) {
        const origin = departure(paddle, floor, launchDx);
        if (chrono) {
          if (!aimPreview || clockNow - aimPreviewAt > 44) {
            aimPreviewAt = clockNow;
            aimPreview = movingAim(origin, speed() * (1 + .42 * neuralCharge), width, floor, paddle,
              railWidth, targets, chrono.projectTarget);
          }
          paintAim(ctx, aimPreview, neural.locked);
        } else {
          const travel = neural.active ? Infinity : speed() * Math.min(1.6, Math.max(.65, height / speed() * 1.05));
          paintAim(ctx, projectedPath(origin, width, floor, paddle, railWidth, targets, travel), neural.locked);
        }
      }
      for (const ball of visibleBalls) {
        if (arrival <= 0) continue;
        if (!motion.matches && ball.trail.length > 1) {
          for (let i=1; i<ball.trail.length; i++) {
            const from = ball.trail[i-1];
            const to = ball.trail[i];
            ctx.strokeStyle = energy ? `rgba(255,154,82,${i/18})` : `rgba(82,218,255,${i/18})`;
            ctx.lineWidth = 1 + i * .45;
            ctx.lineCap = 'round';
            ctx.beginPath();
            ctx.moveTo(from.x, from.y);
            ctx.lineTo(to.x, to.y);
            ctx.stroke();
          }
        }
        ctx.save();
        ctx.globalAlpha = arrival;
        if (!motion.matches) {
          const bloom = 29 + neuralCharge * 21;
          const halo = ctx.createRadialGradient(ball.x, ball.y, 1, ball.x, ball.y, bloom);
          halo.addColorStop(0, energy ? '#ff824b90' : '#57eaff90');
          halo.addColorStop(1, '#0000');
          ctx.fillStyle = halo;
          ctx.fillRect(ball.x-bloom, ball.y-bloom, bloom*2, bloom*2);
          if (neuralCharge > 0) {
            ctx.fillStyle = '#baf5ff';
            for (let i=0; i<10; i++) {
              const angle = i * Math.PI / 5 + sceneTime * .7;
              const reach = 8 + ((i * .17 - sceneTime * 2) % 1 + 1) % 1 * bloom;
              ctx.fillRect(ball.x + Math.cos(angle)*reach, ball.y + Math.sin(angle)*reach, 2, 2);
            }
          }
        }
        ctx.fillStyle = fever ? `hsl(${sceneTime * 410 % 360} 100% 74%)` : energy ? '#ffbb72' : '#f3fcff';
        ctx.beginPath();
        ctx.arc(ball.x, ball.y, radius, 0, Math.PI * 2);
        ctx.fill();
        ctx.restore();
      }
      let strongestWave;
      waves = waves.filter(wave => {
        wave.life -= dt;
        if (wave.life <= 0) return false;
        const arc = 1 - wave.life / .42;
        ctx.save();
        ctx.globalAlpha = wave.life * 1.65;
        ctx.strokeStyle = wave.strong ? '#ffaf77' : '#9eeaff';
        ctx.lineWidth = wave.strong ? 2 : 1;
        ctx.beginPath();
        ctx.ellipse(wave.x, wave.y, 5 + arc*wave.span, 4+arc*wave.span*.59, -.22, 0, 2*Math.PI);
        ctx.stroke();
        if (wave.strong) {
          strongestWave = wave;
          ctx.globalAlpha *= .48;
          ctx.strokeStyle = '#8fe8ff';
          ctx.beginPath();
          ctx.ellipse(wave.x+4, wave.y-1, 7+arc*wave.span, 6+arc*wave.span*.68, -.22, 0, 2*Math.PI);
          ctx.stroke();
        }
        ctx.restore();
        return true;
      });
      lens.hidden = !strongestWave || motion.matches;
      if (!lens.hidden) {
        const { x, y, life, span } = strongestWave;
        const diameter = 22 + (1 - life / .42) * span * 1.8;
        lens.style.transform = `translate(${x - diameter/2}px, ${y - diameter/2}px)`;
        lens.style.width = lens.style.height = `${diameter}px`;
        lens.style.opacity = String(life * 1.7);
      }
      ctx.font = 'bold 12px system-ui';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      for (const drop of drops) {
        ctx.fillStyle = '#ffc48c';
        ctx.beginPath();
        ctx.arc(drop.x, drop.y, 11, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = '#122238';
        ctx.fillText(drop.glyph, drop.x, drop.y);
      }
      particles = particles.filter((particle) => {
        particle.life -= dt;
        if (particle.life <= 0) return false;
        const { x, y, w, h, ring, life, glyph, slice, size, spin, color, seed } = particle;
        ctx.save();
        ctx.translate(x, y);
        ctx.globalAlpha = Math.min(1, life * (ring ? 4 : 2));
        if (ring) {
          ctx.strokeStyle = '#ffe3bd';
          ctx.beginPath();
          for (let ray = 0; ray < 7; ray++) {
            const angle = (ray / 7 + seed) * Math.PI * 2;
            const tx = Math.cos(angle) * Math.min(130, w + 35) / 2;
            const ty = Math.sin(angle) * Math.min(110, h + 35) / 2;
            ctx.moveTo(0, 0);
            ctx.lineTo(tx * 0.42 - ty * 0.12, ty * 0.42 + tx * 0.12);
            ctx.lineTo(tx * 0.66 + ty * 0.1, ty * 0.66 - tx * 0.1);
            ctx.lineTo(tx, ty);
          }
          ctx.stroke();
        } else {
          particle.x += particle.vx * dt;
          particle.y += particle.vy * dt;
          particle.vy += 510 * dt;
          ctx.rotate(spin * life);
          ctx.fillStyle = color;
          ctx.beginPath();
          ctx.moveTo(-size / 2, -size / 2);
          ctx.lineTo(size * 0.65, -size * 0.18);
          ctx.lineTo(size * 0.12, size * 0.7);
          ctx.closePath();
          if (glyph) {
            const glyphWidth = glyph.right - glyph.left;
            const glyphHeight = glyph.bottom - glyph.top;
            ctx.clip();
            ctx.font = glyph.font;
            ctx.fillStyle = glyph.color;
            ctx.fillText(glyph.segment,
              (1 - slice % 3) * glyphWidth / 3, (0.5 - Math.floor(slice / 3)) * glyphHeight / 2);
          } else {
            ctx.fill();
          }
        }
        ctx.restore();
        return true;
      });
    }

    let needsMeasure = false;
    let lastMuseumPhase, lastMuseumFever, lastRailPosition;
    function publishMuseumState(phase) {
      const fever = phase !== 'closed' && feverUntil > time;
      const crossing = rail && (phase === 'transit' || (phase === 'paused' && resumeState === 'transit'));
      const fraction = crossing ? clamp(rail.transit / crossingDuration, 0, 1) : 0;
      const eased = fraction * fraction * (3 - 2 * fraction);
      const drift = rail ? .16 * Math.min(1, rail.elapsed / stopDuration()) : 0;
      const position = rail ? rail.index + (crossing ? drift + (1 - drift) * eased : drift) : null;
      const railPosition = position === null ? null : Math.round(position * 500) / 500;
      if (lastMuseumPhase === phase && lastMuseumFever === fever && lastRailPosition === railPosition) return;
      lastMuseumPhase = phase;
      lastMuseumFever = fever;
      lastRailPosition = railPosition;
      const route = rail && phase !== 'closed' ? { index: rail.index, total: stops.length, position: railPosition,
        element: activeStop(), period: stopName() } : null;
      window.dispatchEvent(new CustomEvent('cs:session', { detail: { phase, fever, rail: route, mode: chrono ? 'chrono' : rail ? 'rail' : 'arcade' } }));
    }

    function tick(now) {
      const dt = previous ? Math.min((now - previous) / 1000, chrono ? .10 : .035) : 0;
      previous = now;
      clockNow = now;
      if (needsMeasure) {
        needsMeasure = false;
        if (rail && state !== 'transit') activeStop().scrollIntoView({ block: 'start', behavior: 'instant' });
        measure();
        if (state === 'intro') {
          title.textContent = chrono || targets.length ? 'Anomalie temporelle détectée' : 'Zone sans anomalie';
          instructions.textContent = chrono || targets.length ? introInstructions : emptyInstructions;
          skip.hidden = !chrono && !targets.length;
          primary.textContent = chrono || targets.length ? 'Mode classique · Lancer' : 'Quitter';
        } else if (!chrono && !rail && !targets.length && state !== 'finished') {
          showPanel('finished', 'Zone de jeu déplacée',
            'La zone visible ne contient plus de cible. Recommencez ou revenez au musée.', 'Quitter le jeu');
        }
      }
      if (state !== 'paused') sceneTime += dt;
      if (state === 'intro' && dialog.classList.contains('cs-disturbance') && !targets.length) {
        dialog.classList.remove('cs-disturbance');
      }
      if (state === 'intro' && targets.length && introTime < 2.8) {
        introTime = motion.matches ? 2.8 : Math.min(2.8, introTime + dt);
        if (introTime >= 1.18 && instructions.textContent !== introInstructions) {
          instructions.textContent = introInstructions;
        }
        if (introTime >= 2.8) dialog.classList.remove('cs-disturbance');
      } else if (state === 'countdown' && !document.hidden && !neural.active) {
        const second = Math.ceil(countdown);
        countdown -= dt;
        if (countdown <= 0 || motion.matches) {
          tone(740, 0.16, 'triangle');
          play(true);
        } else if (Math.ceil(countdown) !== second) {
          count.textContent = String(Math.ceil(countdown)).padStart(2, '0');
          tone(440, 0.16, 'triangle');
        }
      }
      if (state === 'serve') {
        const hint = neural.active ? 'Index pour viser · poing pour charger · paume pour lancer' :
          'Espace, clic ou toucher pour relancer';
        if (serveHint.textContent !== hint) serveHint.textContent = hint;
      }
      if (chrono) {
        const changed = chrono.prepare(width, height);
        if (changed || chronoNeedsTargets) {
          targets = collectTargets(width, height, floor, destroyed, chrono.scope, true);
          chrono.captureTargets(targets);
          chronoNeedsTargets = false;
        } else {
          chrono.updateTargets(targets);
        }
      }
      if (!neural.blocked && (state === 'playing' || state === 'serve')) update(dt);
      if (chrono) {
        const cruising = chronoStarted && !document.hidden && ['playing', 'serve'].includes(state) && !neural.studying;
        if (cruising && feverUntil > time && time >= nextFeverNote) {
          const notes = [196, 293.66, 392, 523.25];
          tone(notes[Math.floor(time*5)%notes.length], .23, 'triangle', .025);
          nextFeverNote = time+.23;
        }
        const retired = chrono.frame(cruising ? dt : 0, state, feverUntil > time, hits, now);
        for (const element of retired) {
          for (const range of chronoRanges.get(element) || []) highlight.delete(range);
          chronoRanges.delete(element);
          destroyed.delete(element);
          revealed.delete(element);
        }
        if (cruising && chrono.complete) {
          state = 'arrival';
          dialog.dataset.csPhase = state;
          balls.length = drops.length = 0;
          discovery.textContent = '';
          pause.disabled = true;
          mixAmbience();
          serveHint.hidden = true;
          arrivalUntil = now + (motion.matches ? 50 : 2450);
          tone(630, .7, 'triangle', .05);
        } else if (state === 'arrival' && now >= arrivalUntil) {
          const archives = recovered.size === 1 ? 'archive récupérée' : 'archives récupérées';
          const titles = completedTitles.size === 1 ? 'titre détruit' : 'titres détruits';
          showPanel('finished', '2046 · La mémoire retrouvée',
            `${recovered.size} ${archives} · ${completedTitles.size} ${titles} · Meilleur combo ×${bestCombo} · Score ${french.format(score)}`, 'Quitter le jeu');
          chrono.report(panel, recovered);
        }
      }
      if (rail && !document.hidden) moveRail(dt);
      refreshHud();
      paint(state === 'paused' ? 0 : dt);
      publishMuseumState(state);
      if (!closeRequested) frame = requestAnimationFrame(tick);
    }

    function close() {
      if (closeRequested) return;
      closeRequested = true;
      neural.stop();
      controller.abort();
      cancelAnimationFrame(frame);
      clearTextStages();
      restoreTargets();
      CSS.highlights.delete(highlightName);
      dialog.close();
      renderer?.destroy();
      chrono?.destroy();
      dialog.remove();
      if (ownsLock) root.classList.remove('cs-scroll-lock');
      if (opener?.isConnected) opener.focus({ preventScroll: true });
      window.scrollTo({ left: scrollPosition.x, top: scrollPosition.y, behavior: 'instant' });
      audio?.close().catch(() => {});
      session = undefined;
      publishMuseumState('closed');
    }

    const introInstructions = chrono
      ? 'IRIS · Cap sur 2046. Les archives viendront à vous. Visez les lettres et les cartels pendant leur passage.'
      : rail
      ? `IRIS · ${stops.length} périodes à traverser. Brisez les dates et les archives avant le prochain passage. La sphère revient au dispositif entre deux périodes.`
      : 'IRIS · Les souvenirs du musée sont prisonniers de la faille. Guidez la sphère avec les flèches, la souris ou le doigt. Après six fragments, R ramène la sphère au dispositif. P met en pause, Échap quitte.';
    const emptyInstructions = 'Aucune archive destructible dans la zone de jeu. Quittez le jeu, faites défiler le musée puis réessayez.';
    const scrollPosition = { x: window.scrollX, y: window.scrollY };
    const ownsLock = !root.classList.contains('cs-scroll-lock');

    listen(dialog, 'cancel', (event) => {
      event.preventDefault();
      close();
    });
    listen(dialog, 'close', close);
    listen(find('.cs-quit'), 'click', close);
    listen(find('.cs-restart'), 'click', () => reset());
    listen(recall, 'click', recallBalls);
    listen(skip, 'click', () => {
      if (state === 'countdown') play(true);
      else if (state === 'intro') ready();
    });
    listen(primary, 'click', () => {
      if (state === 'intro') beginCountdown();
      else if (state === 'paused') togglePause();
      else close();
    });
    listen(find('.cs-neural-toggle'), 'click', () => { if (neural.active) unlockAudio(); });
    listen(neuralStart, 'click', () => {
      const modeToggle = find('.cs-neural-toggle');
      if (!neural.active) modeToggle.click();
      modeToggle.focus();
    });
    listen(pause, 'click', togglePause);
    listen(sound, 'click', () => {
      muted = !muted;
      sound.setAttribute('aria-pressed', String(muted));
      sound.textContent = muted ? 'Son coupé' : 'Son';
      if (!muted) unlockAudio();
      else mixAmbience();
    });
    listen(canvas, 'pointermove', (event) => {
      if (!neural.active && (state === 'playing' || state === 'serve') &&
          (event.pointerType === 'mouse' || canvas.hasPointerCapture(event.pointerId))) {
        movePaddle(event.clientX);
      }
    });
    listen(canvas, 'pointerdown', (event) => {
      if (neural.active || (state !== 'playing' && state !== 'serve')) return;
      movePaddle(event.clientX);
      if (event.pointerType !== 'mouse') canvas.setPointerCapture(event.pointerId);
      if (state === 'serve') play(true);
    });
    listen(window, 'keydown', (event) => {
      if (event.key === 'Escape') {
        event.preventDefault();
        close();
      } else if (event.key.toLowerCase() === 'r' && !event.repeat && state === 'playing') {
        event.preventDefault();
        recallBalls();
      } else if (event.key.toLowerCase() === 'p' && !event.repeat) {
        togglePause();
      } else if ((event.key === 'ArrowLeft' || event.key === 'ArrowRight') &&
          !['INPUT', 'SELECT'].includes(event.target?.tagName)) {
        event.preventDefault();
        keys.add(event.key);
      } else if (event.code === 'Space' && !event.repeat &&
          (state === 'serve' && !neural.active || (state === 'intro' && event.target === primary))) {
        event.preventDefault();
        if (state === 'intro') beginCountdown();
        else play(true);
      }
    });
    listen(window, 'keyup', (event) => keys.delete(event.key));
    listen(window, 'blur', () => {
      keys.clear();
      if (!neural.blocked && ['playing', 'serve', 'transit'].includes(state)) togglePause();
      if (state === 'countdown' && !neural.active) ready();
    });
    listen(window, 'resize', () => { needsMeasure = true; });
    if (document.fonts) listen(document.fonts, 'loadingdone', () => { needsMeasure = true; });

    try {
      root.classList.add('cs-scroll-lock');
      document.body.append(dialog);
      dialog.showModal();
      CSS.highlights.set(highlightName, highlight);
      try {
        renderer = createRenderer(space);
      } catch {
        // Keep the readable Canvas 2D layer when initialization fails.
      }
      reset(true);
      frame = requestAnimationFrame(tick);
      return { close, reset };
    } catch (error) {
      close();
      throw error;
    }
  }

  window.CasseSite = Object.freeze({
    start({ stops = [], chrono = null } = {}) {
      if (session) return true;
      if (!document.body || !window.Highlight || !window.CSS?.highlights ||
          !Intl.Segmenter || !window.HTMLDialogElement?.prototype.showModal) return false;
      session = createSession(chrono ? [] : Array.from(stops).filter(stop => stop instanceof HTMLElement && stop.isConnected), chrono);
      return true;
    },
    quit() {
      session?.close();
    },
    reset() {
      session?.reset();
    }
  });
})();
