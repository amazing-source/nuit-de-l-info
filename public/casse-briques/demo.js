(() => {
  'use strict';

  const museum = document.querySelector('.cs-museum');
  const rooms = [...document.querySelectorAll('.cs-room')];
  const canvas = document.querySelector('.cs-architecture-canvas');
  const backdrop = canvas.parentElement;
  const reduced = matchMedia('(prefers-reduced-motion: reduce)');
  const spacing = 18;
  const accents = [
    [.91, .61, .34], [.44, .81, .89], [.67, .57, .96], [1, .7, .31],
    [.46, .61, 1], [.9, .55, .46], [.51, .77, .60]
  ];
  let renderer, frame = 0, zone = 0, shownZone = 0, tilt = 0, shownTilt = 0;
  let playing = false, fever = false, paused = false, chrono = false, pulse = 0, glow = 0;

  const stops = rooms.filter(room => room.hasAttribute('data-cs-stop'));
  function launch(stations) {
    if (!window.CasseSite.start({ stops: stations })) {
      alert('Le mode Casse-site nécessite un navigateur récent compatible avec CSS Custom Highlight.');
    }
  }
  document.querySelector('#cs-start').addEventListener('click', () => launch(stops));
  document.querySelector('.cs-free-start').addEventListener('click', () => launch([]));

  function geometry() {
    const data = [];
    function triangle(a, b, c, color, surface, normals) {
      const u = b.map((coordinate, i) => coordinate - a[i]);
      const v = c.map((coordinate, i) => coordinate - a[i]);
      const cross = [u[1]*v[2]-u[2]*v[1], u[2]*v[0]-u[0]*v[2], u[0]*v[1]-u[1]*v[0]];
      const magnitude = Math.hypot(...cross) || 1;
      const normal = cross.map(coordinate => coordinate / magnitude);
      [a, b, c].forEach((point, index) => data.push(...point, ...(normals?.[index] || normal), ...color, surface));
    }
    function box(x, y, z, width, height, depth, color, surface = 0) {
      const hx = width/2, hy = height/2, hz = depth/2;
      const points = [
        [x-hx,y-hy,z-hz], [x+hx,y-hy,z-hz], [x+hx,y+hy,z-hz], [x-hx,y+hy,z-hz],
        [x-hx,y-hy,z+hz], [x+hx,y-hy,z+hz], [x+hx,y+hy,z+hz], [x-hx,y+hy,z+hz]
      ];
      for (const [a,b,c,d] of [[0,3,2,1],[4,5,6,7],[0,4,7,3],[1,2,6,5],[0,1,5,4],[3,7,6,2]]) {
        triangle(points[a],points[b],points[c],color,surface);
        triangle(points[a],points[c],points[d],color,surface);
      }
    }
    function ring(x, y, z, radius, thickness, tiltX, tiltY, color, surface) {
      const point = (angle, roll) => {
        const r = radius + thickness*Math.cos(roll);
        const px = Math.cos(angle)*r, py = Math.sin(angle)*r, pz = thickness*Math.sin(roll);
        const ay = py*Math.cos(tiltX)-pz*Math.sin(tiltX);
        const az = py*Math.sin(tiltX)+pz*Math.cos(tiltX);
        const nx = Math.cos(angle) * Math.cos(roll);
        const ny = Math.sin(angle) * Math.cos(roll);
        const nz = Math.sin(roll);
        const vertical = ny*Math.cos(tiltX) - nz*Math.sin(tiltX);
        const depth = ny*Math.sin(tiltX) + nz*Math.cos(tiltX);
        return {
          position: [x+px*Math.cos(tiltY)+az*Math.sin(tiltY), y+ay, z+az*Math.cos(tiltY)-px*Math.sin(tiltY)],
          normal: [nx*Math.cos(tiltY)+depth*Math.sin(tiltY), vertical, depth*Math.cos(tiltY)-nx*Math.sin(tiltY)]
        };
      };
      for (let i=0; i<36; i++) {
        const start = i*Math.PI/18, end = (i+1)*Math.PI/18;
        for (let j=0; j<6; j++) {
          const low = j*Math.PI/3, high = (j+1)*Math.PI/3;
          const a = point(start,low), b = point(end,low), c = point(end,high), d = point(start,high);
          triangle(a.position,b.position,c.position,color,surface,[a.normal,b.normal,c.normal]);
          triangle(a.position,c.position,d.position,color,surface,[a.normal,c.normal,d.normal]);
        }
      }
    }
    function crystal(x, y, z, width, height, color, surface = 2) {
      const points = [[x-width,y,z],[x,y,z-width],[x+width,y,z],[x,y,z+width]];
      for (let face=0; face<4; face++) {
        const start = points[face], end = points[(face+1)%4];
        triangle(start,end,[x,y+height,z],color,surface);
        triangle(end,start,[x,y-height,z],color,surface);
      }
    }

    const stone = [.25,.32,.38], metal = [.48,.54,.57], dark = [.095,.14,.18];
    const warm = [1,.84,.64], white = [.77,.88,1];
    rooms.forEach((_, index) => {
      const z = -index * spacing, color = accents[index];
      const px = 2.8;
      box(0,-1.92,z,16,.22,spacing,stone,3);
      for (const x of [-1.56, .10]) {
        box(x,-1.795,z,.045,.02,spacing,[.32,.56,.67],1);
        for (const offset of [-6,-2,2,6]) box(x,-1.777,z+offset,.12,.021,.57,white,1);
      }
      box(0,4.6,z,16,.22,spacing,dark);
      for (const side of [-1,1]) {
        box(side*7.7,1.3,z,.32,6.6,spacing,stone);
        box(side*6.92,-1.78,z,.042,.026,spacing,color,1);
        box(side*4.05,4.38,z,.078,.04,spacing,white,1);
        for (const offset of [-7,-2,3,8]) {
          box(side*6.91,1.28,z+offset,.6,6.3,.50,metal,2);
          box(side*6.58,1.20,z+offset,.018,5.4,.052,warm,1);
        }
      }
      for (const offset of [-8,-3.3,1.4,6.1]) {
        box(0,4.18,z+offset,15.3,.43,.84,stone);
        box(0,3.94,z+offset+.11,13.2,.045,.112,warm,1);
      }
      for (const side of [-1,1]) {
        box(side*5.96,1.23,z-8.8,3.5,6.3,.4,dark);
        box(side*4.24,1.18,z-8.57,.026,5.8,.025,color,1);
      }
      box(px,-1.57,z,5.1,.42,4.8,dark,2);
      box(px,-1.33,z,4.8,.065,4.5,metal,2);
      box(px,-1.39,z+2.35,4.78,.033,.045,color,1);
      box(px,-1.04,z,2.25,.58,2.12,dark,2);
      box(px,-.73,z,2.25,.033,2.12,metal,2);
      // A recessed holographic display on the right wing of each gallery.
      box(6.6,1.15,z-5.8,1.45,2.65,.18,dark,2);
      box(6.6,2.46,z-5.69,1.42,.032,.025,color,1);
      for (let row=0; row<7; row++) {
        box(6.56-(row%3)*.10,1.93-row*.19,z-5.695,.86+(row%3)*.19,.022,.024,color,1);
      }

      if (index === 0 || index === 3) {
        ring(px,1.15,z,1.73,.11,.14,-.27,metal,2);
        ring(px,1.15,z,1.39,.08,.72,.55,color,2);
        ring(px,1.15,z,1.16,.065,-.54,-.74,metal,2);
        crystal(px,1.15,z,.34,.55,color,1);
      } else if (index === 1) {
        box(px,1.10,z,2.00,3.55,.28,metal,2);
        box(px,1.17,z+.155,1.81,3.12,.03,dark,2);
        for (let row=0; row<5; row++) for (let col=0; col<3; col++) {
          box(px+(col-1)*.48,2.38-row*.51,z+.18,.29,.26,.02,row%2 ? color : white,1);
        }
        box(px,-.53,z+.17,.40,.045,.04,color,1);
      } else if (index === 2) {
        for (const side of [-1,1]) {
          for (let row=-1; row<=1; row++) {
            ring(px+side*1.01,-.10,z+row*.89,.41,.095,0,Math.PI/2,metal,2);
          }
          box(px+side*.92,.17,z,.18,.18,2.3,dark);
        }
        box(px,.52,z,1.65,.55,2.12,color,2);
        box(px+.34,1.07,z+.61,.19,1.12,.19,metal,2);
        box(px+.34,1.66,z+.64,.65,.30,.39,color,1);
        box(px-.50,.86,z-.56,.6,.11,1.11,white,2);
      } else if (index === 4) {
        crystal(px,1.12,z,1.07,1.64,color,2);
        for (const height of [.33,1.15,1.98]) ring(px,height,z,1.30,.034,1.18,.4,color,1);
      } else if (index === 5) {
        for (let i=0; i<7; i++) {
          box(px+(i-3)*.39,.86+(i%3)*.22,z+i*.12,.29,2.0,.62,i%2 ? color : metal,2);
          box(px+(i-3)*.39,.86+(i%3)*.22+.97,z+i*.12+.32,.26,.026,.018,color,1);
        }
      } else {
        for (let i=0; i<21; i++) {
          const x = px+(i%7-3)*.45, dz = (Math.floor(i/7)-1)*.52;
          const height = .55 + Math.abs(Math.sin(i*1.52)) * 1.56;
          crystal(x,-.62+height*.48,z+dz,.26,height*.51,i%3 ? color : stone,2);
        }
      }
      if (index === rooms.length - 1) box(0,1.4,z-10.0,16,6.5,.4,dark);
    });
    return new Float32Array(data);
  }

  function createRenderer(gl) {
    const program = gl.createProgram();
    function attach(type, code) {
      const shader = gl.createShader(type);
      gl.shaderSource(shader, code);
      gl.compileShader(shader);
      gl.attachShader(program, shader);
      gl.deleteShader(shader);
    }
    attach(gl.VERTEX_SHADER, `
      attribute vec3 position, normal, color;
      attribute float surface;
      uniform vec3 eye;
      uniform vec2 projection;
      uniform float yaw, rise;
      varying vec3 vPosition, vNormal, vColor;
      varying float vSurface;
      void main() {
        vec3 rel = position-eye;
        float c=cos(yaw), s=sin(yaw);
        vec3 view = vec3(c*rel.x-s*rel.z,rel.y,s*rel.x+c*rel.z);
        gl_Position = vec4(view.x*projection.x,view.y*projection.y-view.z*rise,-1.004*view.z-.24,-view.z);
        vPosition=position; vNormal=normal; vColor=color; vSurface=surface;
      }`);
    attach(gl.FRAGMENT_SHADER, `
      precision highp float;
      uniform vec3 eye;
      uniform float mode, fever, clock;
      varying vec3 vPosition, vNormal, vColor;
      varying float vSurface;
      void main() {
        vec3 n=normalize(vNormal);
        vec3 view=normalize(eye-vPosition);
        float key=abs(dot(n,normalize(vec3(-.44,.86,.27))));
        float sheen=pow(max(0.,dot(n,normalize(view+vec3(.30,.87,-.22)))),8.);
        float z=mod(vPosition.z+9.,18.)-9.;
        float overhead=.38+.62*exp(-abs(z)*.19);
        vec3 rgb=vColor*(.29+key*.56)*overhead;
        if(vSurface == 1.) rgb=vColor*(.87+.28*overhead);
        if(vSurface == 2.) rgb+=vec3(.49,.65,.79)*sheen*.41;
        if(vSurface == 3.) {
          vec2 grout = abs(fract((vPosition.xz+.012)*vec2(.48,.32)) - .5);
          float seam=smoothstep(.46,.498,max(grout.x,grout.y));
          rgb*=.70 - .21*seam;
          float offset=(vPosition.x-2.8)*.70;
          rgb+=vec3(.64,.42,.25) * exp(-abs(z)*.72-offset*offset)*.28;
        }
        float spot=exp(-length(vec2((vPosition.x-2.8)*.52,z*.31))*.67);
        rgb+=vec3(.19,.27,.34)*spot*key;
        rgb+=vec3(.04,.16,.28)*mode*(spot+.28);
        vec3 spectrum=.55+.45*cos(vec3(0.,2.1,4.2)+clock*3.1+z*.48);
        rgb+=spectrum*fever*(.08+spot*.24)*(vSurface == 1. ? 1.8 : 1.);
        float fog=1.-exp(-length(eye-vPosition)*.032);
        gl_FragColor=vec4(mix(rgb,vec3(.047,.079,.114),fog),1.);
      }`);
    gl.linkProgram(program);
    if (!gl.getProgramParameter(program, gl.LINK_STATUS)) {
      gl.deleteProgram(program);
      return null;
    }
    gl.useProgram(program);
    const uniforms = Object.fromEntries(['eye','projection','yaw','rise','mode','fever','clock']
      .map(name => [name,gl.getUniformLocation(program,name)]));
    const vertices = geometry();
    const buffer = gl.createBuffer();
    gl.bindBuffer(gl.ARRAY_BUFFER,buffer);
    gl.bufferData(gl.ARRAY_BUFFER,vertices,gl.STATIC_DRAW);
    for (const [name,size,offset] of [['position',3,0],['normal',3,12],['color',3,24],['surface',1,36]]) {
      const attribute = gl.getAttribLocation(program,name);
      gl.enableVertexAttribArray(attribute);
      gl.vertexAttribPointer(attribute,size,gl.FLOAT,false,40,offset);
    }
    gl.enable(gl.DEPTH_TEST);
    gl.clearColor(.047,.079,.114,1);

    return (at, angle, power, anomaly, now) => {
      const aspect = canvas.width / canvas.height;
      const narrow = Math.min(1, Math.max(0, (1.3-aspect)/.84));
      const fov = 1.43 - narrow*.28;
      gl.viewport(0,0,canvas.width,canvas.height);
      gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);
      gl.uniform3f(uniforms.eye,-.8 + narrow*2.85 + angle*.52,.35,8.2-at*spacing);
      gl.uniform2f(uniforms.projection,fov/aspect,fov);
      gl.uniform1f(uniforms.yaw,.03+angle*.036+narrow*.017);
      gl.uniform1f(uniforms.rise,narrow*.13);
      gl.uniform1f(uniforms.mode,anomaly);
      gl.uniform1f(uniforms.fever,power);
      gl.uniform1f(uniforms.clock,now);
      gl.drawArrays(gl.TRIANGLES,0,vertices.length/10);
    };
  }

  function updateZone() {
    if (playing) return;
    const center = innerHeight*.50;
    let closest = Infinity;
    rooms.forEach((room,index) => {
      const rect = room.getBoundingClientRect();
      const distance = Math.abs(rect.top + rect.height/2 - center);
      if (distance < closest) {
        closest = distance;
        zone = index;
      }
    });
    invalidate();
  }

  function resize() {
    const ratio = Math.min(devicePixelRatio || 1, 1.35, Math.sqrt(1400000 / Math.max(1, innerWidth*innerHeight)));
    canvas.width = Math.max(1, Math.round(innerWidth * ratio));
    canvas.height = Math.max(1, Math.round(innerHeight * ratio));
    updateZone();
    invalidate();
  }

  function invalidate() {
    if (!frame && renderer && !document.hidden && !chrono) frame = requestAnimationFrame(paint);
  }

  function paint(now) {
    frame = 0;
    const still = reduced.matches;
    shownZone += (zone - shownZone) * (still ? 1 : .16);
    shownTilt += (tilt - shownTilt) * (still ? 1 : .10);
    glow += ((playing ? 1 : 0) - glow) * (still ? 1 : .14);
    pulse += ((fever ? 1 : 0) - pulse) * (still ? 1 : .16);
    if (Math.abs(zone-shownZone) < .003) shownZone = zone;
    renderer(shownZone, shownTilt, pulse, glow, still || paused ? 0 : now/1000);
    if (shownZone !== zone || Math.abs(tilt-shownTilt) > .005 ||
        Math.abs(Number(playing)-glow) > .005 || Math.abs(Number(fever)-pulse) > .005 ||
        (fever && !paused && !still)) invalidate();
  }

  function initialize() {
    try {
      const gl = canvas.getContext('webgl', { alpha: false, antialias: true, powerPreference: 'low-power' });
      renderer = gl && createRenderer(gl);
    } catch {
      renderer = null;
    }
    backdrop.classList.toggle('cs-architecture-live', Boolean(renderer));
    resize();
  }

  canvas.addEventListener('webglcontextlost', event => {
    event.preventDefault();
    cancelAnimationFrame(frame);
    frame = 0;
    renderer = null;
    backdrop.classList.remove('cs-architecture-live');
  });
  canvas.addEventListener('webglcontextrestored', initialize);
  window.addEventListener('resize', resize, { passive: true });
  window.addEventListener('scroll', updateZone, { passive: true });
  window.addEventListener('pointermove', event => {
    if (playing || reduced.matches || event.pointerType !== 'mouse') return;
    tilt = event.clientX / innerWidth * 2 - 1;
    invalidate();
  }, { passive: true });
  document.addEventListener('visibilitychange', invalidate);
  reduced.addEventListener('change', () => { tilt = 0; invalidate(); });
  window.addEventListener('cs:session', ({ detail }) => {
    const wasPlaying = playing;
    playing = detail.phase !== 'closed';
    chrono = playing && detail.mode === 'chrono';
    if (chrono && frame) {
      cancelAnimationFrame(frame);
      frame = 0;
    }
    paused = detail.phase === 'paused' || detail.phase === 'finished';
    fever = detail.fever;
    museum.classList.toggle('cs-museum-playing', playing);
    museum.classList.toggle('cs-museum-rail', Boolean(detail.rail));
    museum.classList.toggle('cs-museum-moving', detail.phase === 'transit');
    if (!wasPlaying && playing) tilt = shownTilt;
    if (detail.rail) {
      const room = rooms.indexOf(detail.rail.element);
      if (room >= 0) zone = room + (reduced.matches ? 0 : detail.rail.position - detail.rail.index);
    } else if (!playing) {
      updateZone();
    }
    invalidate();
  });
  initialize();
  shownZone = zone;
})();
