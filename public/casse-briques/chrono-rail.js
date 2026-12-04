(() => {
  'use strict';

  const firstYear = 2006, lastYear = 2046, stride = 8;
  const lastDistance = (lastYear - firstYear + 1) * stride;
  const catalog = [
    [2006,'New Horizons','La NASA lance la sonde qui survolera Pluton en 2015.','orb','https://science.nasa.gov/mission/new-horizons/'],
    [2007,'Le téléphone multitouch','Apple présente l’iPhone avec un écran tactile multipoint.','glass','https://www.apple.com/newsroom/2007/01/09Apple-Reinvents-the-Phone-with-iPhone/'],
    [2007,'Dawn','La NASA lance la sonde destinée à Vesta et à Cérès.','sail','https://www.nasa.gov/wp-content/uploads/2026/10/nasas-discovery-program-21st-c-e-book.pdf#page=16'],
    [2009,'Kepler','Un télescope spatial part à la recherche de planètes autour d’autres étoiles.','orb','https://science.nasa.gov/mission/kepler/in-depth/'],
    [2010,'La voile solaire IKAROS','La JAXA démontre une propulsion par pression de la lumière.','sail','https://www.isas.jaxa.jp/en/missions/spacecraft/past/ikaros.html'],
    [2012,'Curiosity','Le rover de la NASA atteint le cratère Gale sur Mars.','glass','https://science.nasa.gov/mission/msl-curiosity/'],
    [2014,'Philae sur une comète','Le robot de la mission Rosetta se pose sur la comète 67P.','glass','https://www.esa.int/Science_Exploration/Space_Science/Rosetta/Touchdown%21_Rosetta_s_Philae_probe_lands_on_comet'],
    [2015,'Pluton de près','New Horizons réalise le premier survol rapproché de Pluton.','orb','https://science.nasa.gov/mission/new-horizons/'],
    [2016,'Juno autour de Jupiter','La sonde de la NASA entre en orbite polaire autour de la planète.','orb','https://www.jpl.nasa.gov/who-we-are/history/'],
    [2018,'InSight','Une mission se pose sur Mars pour étudier son activité sismique.','glass','https://www.jpl.nasa.gov/who-we-are/history/'],
    [2019,'L’ombre de M87*','L’Event Horizon Telescope publie la première image d’un trou noir.','orb','https://eventhorizontelescope.org/press-release-april-10-2019-astronomers-capture-first-image-black-hole'],
    [2021,'AlphaFold','Une base ouverte rend accessibles des structures de protéines prédites.','helix','https://deepmind.google/science/alphafold/'],
    [2022,'Le champ profond de Webb','Le télescope dévoile des galaxies lointaines dans l’infrarouge.','orb','https://science.nasa.gov/asset/webb/webbs-first-deep-field-unveiled-nircam-image/'],
    [2023,'Casgevy','La FDA approuve sa première thérapie fondée sur CRISPR.','helix','https://www.fda.gov/news-events/press-announcements/fda-approves-first-gene-therapies-treat-patients-sickle-cell-disease'],
    [2027,'Fenêtres climatiques','Des façades ajustent leur transparence et affichent leur consommation d’énergie.','glass'],
    [2029,'Les récifs témoins','Des structures poreuses suivent le retour de la vie marine dans des ports réhabilités.','helix'],
    [2031,'Jardins de pluie','Des jardins suspendus collectent l’eau de pluie et rafraîchissent les passages du quartier.','sail'],
    [2034,'Ateliers partagés','Des silhouettes lumineuses rejouent les gestes d’un artisan à distance.','helix'],
    [2036,'Cartes du silence','Des capteurs dessinent la carte sonore d’une ville pour guider la création de zones calmes.','glass'],
    [2038,'Cinémathèque solaire','La chaleur du jour alimente des projections nocturnes d’archives dans la brume.','sail'],
    [2040,'Orbites communes','Des maquettes lumineuses montrent la circulation des objets autour de la Terre.','orb'],
    [2043,'Banque des matières','Des échantillons retracent la provenance et le réemploi des matériaux d’un bâtiment.','glass'],
    [2046,'Atlas des continuités','Un atlas relie passages végétalisés, jardins et habitats urbains.','helix'],
    [2046,'Cœur gyroscopique','La sculpture conserve la mémoire du musée dans un ensemble d’anneaux lumineux.','orb']
  ].map(([year, title, text, shape, source], number) => ({
    year, title, text, shape, source, id: `archive-${number}`
  }));
  const accents = [[.38,.69,.83],[.27,.84,.83],[.69,.55,.88],[.94,.63,.36]];
  const clamp = (x, a, b) => Math.min(b, Math.max(a, x));
  const mix = (a,b,t) => a+(b-a)*t;
  const path = z => [2.4*Math.sin(z*.038)+1.2*Math.sin(z*.077), .55*Math.sin(z*.024)];
  const eraColor = z => {
    const age = clamp(z/lastDistance*3,0,3);
    const base = Math.floor(age);
    return accents[base].map((value,i) => mix(value,accents[Math.min(3,base+1)][i],age-base));
  };

  const records = [];
  for (let year=firstYear; year<=lastYear; year++) {
    const entries = catalog.filter(record => record.year === year);
    for (const [part, record] of (entries.length ? entries : [{ year }]).entries()) {
      const index = year-firstYear;
      const z = index*stride + 12 + part*2.7;
      const side = (index+part)%2 ? 1 : -1;
      records.push({ ...record, z, side, caption: index%3, key: record.id || String(year) });
    }
  }

  function cameraAt(distance, width, height, still) {
    const [x,y] = path(distance);
    const [ahead] = path(distance+13);
    const yaw = Math.atan2(ahead-x,13)*.75;
    return { x, y:y+(still ? 0 : .10*Math.sin(distance*.054)), z:distance,
      c:Math.cos(yaw), s:Math.sin(yaw), focal:Math.min(height*.87,width*1.12), width,height };
  }

  function project(camera,x,y,z) {
    const depth = (x-camera.x)*camera.s+(z-camera.z)*camera.c;
    return {
      x:camera.width*.5+camera.focal*((x-camera.x)*camera.c-(z-camera.z)*camera.s)/Math.max(depth,.1),
      y:camera.height*.43-camera.focal*(y-camera.y)/Math.max(depth,.1), depth
    };
  }

  function meshBuilder() {
    const values = [];
    function face(a,b,c,material) {
      const u=b.map((value,i)=>value-a[i]), v=c.map((value,i)=>value-a[i]);
      const n=[u[1]*v[2]-u[2]*v[1],u[2]*v[0]-u[0]*v[2],u[0]*v[1]-u[1]*v[0]];
      const length=Math.hypot(...n)||1;
      for(const point of [a,b,c]) values.push(...point,...n.map(value=>value/length),material);
    }
    function quad(a,b,c,d,material) { face(a,b,c,material); face(a,c,d,material); }
    return { values, face, quad };
  }

  function corridorMesh() {
    const mesh=meshBuilder();
    const length=108;
    const ring=(angle,z,r=0)=>[Math.cos(angle)*(7.8+r),1.25+Math.sin(angle)*(5.45+r),z];
    for(let z=-20;z<length;z+=2) {
      for(let side=0;side<42;side++) {
        const a=side*Math.PI/21, b=(side+1)*Math.PI/21;
        mesh.quad(ring(a,z),ring(b,z),ring(b,z+2),ring(a,z+2),0);
      }
      // Two ribbons follow different curves through the tunnel cross-section.
      for (const offset of [.58,3.8]) {
        const a=offset+.46*Math.sin(z*.115), b=offset+.46*Math.sin((z+2)*.115);
        mesh.quad(ring(a,z,-1.05),ring(a+.045,z,-1.05),ring(b+.045,z+2,-1.05),ring(b,z+2,-1.05),1);
      }
    }
    for(let z=-16;z<length;z+=8) {
      for(let side=0;side<42;side++) {
        const a=side*Math.PI/21,b=(side+1)*Math.PI/21;
        mesh.quad(ring(a,z,-.48),ring(b,z,-.48),ring(b,z+.14,-.48),ring(a,z+.14,-.48),2);
      }
    }
    return mesh.values;
  }

  function sculpture(shape) {
    const mesh=meshBuilder();
    function tube(point,radius,steps,material) {
      for(let i=0;i<steps;i++) for(let j=0;j<7;j++) {
        const vertex=(k,l)=>{
          const a=k/steps*Math.PI*2, b=l/7*Math.PI*2;
          const [x,y,z]=point(a);
          return [x+radius*Math.cos(a)*Math.cos(b), y+radius*Math.sin(a)*Math.cos(b), z+radius*Math.sin(b)];
        };
        mesh.quad(vertex(i,j),vertex(i+1,j),vertex(i+1,j+1),vertex(i,j+1),material);
      }
    }
    if(shape==='orb' || shape==='arrival') {
      for (const [size,angle,material] of [[1.45,.2,2],[1.13,.85,1],[.85,-.9,2]]) {
        tube(a=>[Math.cos(a)*size,Math.sin(a)*size*Math.cos(angle),Math.sin(a)*size*Math.sin(angle)],
          .035,52,material);
      }
    } else if(shape==='helix') {
      for(const sign of [-1,1]) {
        tube(a=>[Math.cos(a*2)*.75*sign, (a/Math.PI-1)*1.32, Math.sin(a*2)*.57*sign],.044,48,1);
      }
      for (let i=0;i<8;i++) {
        const angle=i*Math.PI/2, y=(i/8-.5)*2.56;
        mesh.quad([Math.cos(angle)*.76,y,Math.sin(angle)*.57],[-Math.cos(angle)*.76,y,-Math.sin(angle)*.57],
          [-Math.cos(angle)*.76,y+.045,-Math.sin(angle)*.57],[Math.cos(angle)*.76,y+.045,Math.sin(angle)*.57],2);
      }
    } else if (shape==='sail') {
      for (let i=0;i<8;i++) {
        const a=i*Math.PI/4,b=a+Math.PI/4;
        mesh.quad([0,0,.42],[Math.cos(a)*1.44,Math.sin(a)*1.44,.02],
          [Math.cos((a+b)/2)*1.61,Math.sin((a+b)/2)*1.61,-.18],[Math.cos(b)*1.44,Math.sin(b)*1.44,.02],2);
      }
      tube(a=>[Math.cos(a)*1.48,Math.sin(a)*1.48,.06],.025,45,1);
    } else {
      for(let i=0;i<5;i++) {
        const x=(i-2)*.38;
        mesh.quad([x- .15,-1.22,-.25],[x+.15,-1.10,.14],[x+.24,1.14,.28],[x-.15,1.34,-.14],2);
        mesh.quad([x-.15,-1.22,-.24],[x-.15,1.34,-.13],[x-.134,1.34,-.13],[x-.134,-1.22,-.24],1);
      }
    }
    const a=[-.35,0,0],b=[0,0,-.35],c=[.35,0,0],d=[0,0,.35];
    for(const [u,v] of [[a,b],[b,c],[c,d],[d,a]]) {
      mesh.face(u,v,[0,.64,0],1); mesh.face(v,u,[0,-.64,0],1);
    }
    return mesh.values;
  }

  function createWorld(canvas) {
    const gl=canvas.getContext('webgl',{alpha:false,antialias:false,powerPreference:'low-power'});
    if(!gl) return null;
    const program=gl.createProgram();
    function attach(type, code) {
      const shader=gl.createShader(type);
      gl.shaderSource(shader,code);
      gl.compileShader(shader);
      gl.attachShader(program,shader);
      gl.deleteShader(shader);
    }
    attach(gl.VERTEX_SHADER,`
      attribute vec3 point, normal;
      attribute float material;
      uniform vec3 eye, placement;
      uniform vec2 angle, projection;
      uniform float aspect, kind, clock, terminal, memories;
      varying vec3 vWorld, vNormal;
      varying float vMaterial, vDepth;
      vec2 path(float z) {
        return vec2(2.4*sin(z*.038)+1.2*sin(z*.077),.55*sin(z*.024));
      }
      void main() {
        vec3 p=point;
        if(kind<.5) {
          p.z+=placement.z;
          float width=1.+.65*smoothstep(294.,325.,p.z)+.09*sin(p.z*.067);
          p.x*=width;
          p.y*=1.+.30*smoothstep(300.,325.,p.z);
          float organic=smoothstep(124.,270.,p.z);
          p.x+=sin(p.y*.38+p.z*.06)*organic*.62;
          p.y+=cos(p.x*.31-p.z*.075)*organic*.52;
          p.xy+=path(p.z);
        } else if(kind<1.5) {
          float turn=clock*.44+placement.z*.019;
          float c=cos(turn),s=sin(turn);
          p=vec3(c*p.x-s*p.z,p.y,s*p.x+c*p.z)*aspect+placement;
        } else {
          p.z=eye.z+mod(p.z-eye.z,54.);
          p.xy+=path(p.z);
          if(terminal>.001) {
            float a=point.z*.19+clock*.30;
            float radius=1.5+mod(point.x+9.,1.)*3.7;
            vec3 orbit=eye+vec3(cos(a)*radius,sin(a*1.9)*radius*.48,8.+sin(a)*2.);
            p=mix(p,orbit,terminal);
          }
        }
        vec3 rel=p-eye;
        float z=dot(rel.xz,angle.yx);
        float x=dot(rel.xz,vec2(angle.x,-angle.y));
        gl_Position=vec4(x*projection.x,rel.y*projection.y+z*.14,1.004*z-.26,z);
        gl_PointSize=clamp(35./max(5.,z),1.,4.);
        vWorld=p;vNormal=normal;vMaterial=material;vDepth=z;
      }`);
    attach(gl.FRAGMENT_SHADER,`
      precision highp float;
      uniform vec3 tint;
      uniform float kind, fever, clock, terminal, memories;
      varying vec3 vWorld,vNormal;
      varying float vMaterial,vDepth;
      void main() {
        float fog=exp(-max(0.,vDepth)*.042);
        float silk=.5+.5*sin(vWorld.z*.36+vWorld.x*.48-clock*2.5);
        vec3 base=vec3(.014,.028,.052);
        vec3 spectrum=.55+.45*cos(vec3(.1,2.1,4.2)+vWorld.z*.32-clock*3.);
        if(kind>1.5) {
          float radius=length(gl_PointCoord-.5)*2.;
          if(radius>1.) discard;
          vec3 pointColor=mix(tint,vec3(1.,.72,.35),terminal*.75);
          gl_FragColor=vec4(pointColor,(1.-radius)*fog*(.42+.44*terminal));
          return;
        }
        float light=abs(dot(normalize(vNormal),normalize(vec3(.31,.78,.42))));
        float band=.45+.55*pow(.5+.5*sin(vWorld.z*.57),3.);
        vec3 rgb=base+tint*(.09+.18*light)*band;
        if(vMaterial>.5) {
          float pulse=.72+.28*silk;
          rgb=tint*(vMaterial<1.5 ? pulse : (.20+.34*light));
        }
        if(kind>.5) rgb+=tint*.18;
        if(kind<.5 && vMaterial<.5) {
          float floorGlow=exp(-abs(vWorld.y+3.7)*1.4)*exp(-abs(vWorld.x)*.18);
          rgb+=tint*floorGlow*band*.25;
        }
        rgb+=spectrum*fever*(.03+.20*silk)*(vMaterial>.5?1.8:1.);
        rgb+=vec3(.64,.36,.19)*terminal*(.05+.12*light)*(.55+min(memories,22.)*.015);
        gl_FragColor=vec4(mix(base,rgb,fog),kind>.5 && vMaterial>1.5 ? .68 : 1.);
      }`);
    gl.linkProgram(program);
    if(!gl.getProgramParameter(program,gl.LINK_STATUS)) { gl.deleteProgram(program);return null; }
    gl.useProgram(program);
    const attributes=['point','normal','material'].map(name=>gl.getAttribLocation(program,name));
    for (const index of attributes) gl.enableVertexAttribArray(index);
    const u=Object.fromEntries(['eye','placement','angle','projection','aspect','kind','clock','terminal','tint','fever','memories']
      .map(name=>[name,gl.getUniformLocation(program,name)]));
    function upload(values) {
      const buffer=gl.createBuffer();
      gl.bindBuffer(gl.ARRAY_BUFFER,buffer);
      gl.bufferData(gl.ARRAY_BUFFER,new Float32Array(values),gl.STATIC_DRAW);
      return { buffer, count:values.length/7 };
    }
    const tunnel=upload(corridorMesh());
    const figures=Object.fromEntries(['orb','helix','glass','sail','arrival'].map(shape=>[shape,upload(sculpture(shape))]));
    const particles=[];
    for (let i=0;i<460;i++) particles.push(Math.sin(i*17.1)*7,Math.cos(i*13.8)*4.5,i*.41,0,1,0,1);
    const cloud=upload(particles);
    gl.enable(gl.DEPTH_TEST);
    gl.enable(gl.BLEND);
    gl.blendFunc(gl.SRC_ALPHA,gl.ONE_MINUS_SRC_ALPHA);
    gl.clearColor(.014,.028,.052,1);
    function draw(mesh,mode,count=mesh.count) {
      gl.bindBuffer(gl.ARRAY_BUFFER,mesh.buffer);
      gl.vertexAttribPointer(attributes[0],3,gl.FLOAT,false,28,0);
      gl.vertexAttribPointer(attributes[1],3,gl.FLOAT,false,28,12);
      gl.vertexAttribPointer(attributes[2],1,gl.FLOAT,false,28,24);
      gl.drawArrays(mode,0,count);
    }
    const debug=gl.getExtension('WEBGL_debug_renderer_info');
    const renderer=debug ? gl.getParameter(debug.UNMASKED_RENDERER_WEBGL) : '';
    return {
      software:/swiftshader|llvmpipe|software/i.test(renderer),
      render(camera, exhibits, now, fever, terminal, memories, quality) {
        if(gl.isContextLost()) return false;
        gl.viewport(0,0,canvas.width,canvas.height);
        gl.clear(gl.COLOR_BUFFER_BIT|gl.DEPTH_BUFFER_BIT);
        gl.uniform3f(u.eye,camera.x,camera.y,camera.z);
        gl.uniform2f(u.angle,camera.c,camera.s);
        gl.uniform2f(u.projection,2*camera.focal/camera.width,2*camera.focal/camera.height);
        gl.uniform3fv(u.tint,eraColor(camera.z));
        gl.uniform1f(u.clock,now);
        gl.uniform1f(u.fever,fever);
        gl.uniform1f(u.terminal,terminal);
        gl.uniform1f(u.memories,memories);
        gl.uniform1f(u.kind,0);
        const offset=Math.floor(camera.z/16)*16;
        gl.uniform3f(u.placement,0,0,offset);
        draw(tunnel,gl.TRIANGLES);
        gl.uniform1f(u.kind,1);
        for(const entry of exhibits) {
          if(!entry.shape || entry.z-camera.z < 1 || entry.z-camera.z > 65) continue;
          const [x,y]=path(entry.z);
          gl.uniform3f(u.placement,x-entry.side*2.65,y+.76,entry.z);
          gl.uniform1f(u.aspect,1.25);
          gl.uniform3fv(u.tint,eraColor(entry.z));
          draw(figures[entry.shape],gl.TRIANGLES);
        }
        if(terminal>0) {
          gl.uniform3f(u.placement,camera.x,camera.y,camera.z+12);
          gl.uniform1f(u.aspect,2.65*terminal);
          draw(figures.arrival,gl.TRIANGLES);
        }
        if(quality!=='low' || terminal>0) {
          gl.uniform1f(u.kind,2);
          gl.uniform3fv(u.tint,eraColor(camera.z));
          gl.depthMask(false);
          draw(cloud,gl.POINTS,terminal>0 ? Math.min(cloud.count,95+memories*7) : cloud.count);
          gl.depthMask(true);
        }
        return true;
      },
      destroy() {
        [tunnel,cloud,...Object.values(figures)].forEach(({buffer})=>gl.deleteBuffer(buffer));
        gl.deleteProgram(program);
        gl.getExtension('WEBGL_lose_context')?.loseContext();
      }
    };
  }

  function createJourney() {
    const reduced=matchMedia('(prefers-reduced-motion: reduce)');
    const live=new Map(), samples=new Map(), visited=new Set();
    let canvas, world, scope, dialog, signal, timeline, speedChoice, qualityChoice, reportPanel;
    let distance=0, sampleDistance=0, width=0, height=0, pace=1, quality='auto';
    let feverLight=0, terminalLight=0, lastSample=0, frameSum=0, frameCount=0, sampleSum=0;
    let lastDraw=0;
    let scaleLimit=1;
    const ringTime = () => (reduced.matches ? .70 : 1);
    const travelSpeed = () => 2.4 * pace * ringTime();
    const element = (tag, className, value) => {
      const item=document.createElement(tag);
      item.className=className;
      if(value) item.textContent=value;
      return item;
    };

    function initialize() {
      try { world=createWorld(canvas); } catch { world=null; }
      canvas.hidden=!world;
    }

    function mount(host) {
      dialog=host;
      canvas=element('canvas','cs-chrono-world');
      canvas.setAttribute('aria-hidden','true');
      canvas.addEventListener('webglcontextlost',event=>{
        event.preventDefault();
        canvas.hidden=true;
      });
      canvas.addEventListener('webglcontextrestored',initialize);
      scope=element('div','cs-chrono-captions');
      host.prepend(canvas,scope);
      const navigation=element('div','cs-chrono-navigation');
      timeline=element('progress','cs-chrono-timeline');
      timeline.max=lastYear-firstYear+1;
      timeline.value=0;
      timeline.setAttribute('aria-label','Chronologie de 2006 à 2046');
      signal=element('output','cs-chrono-year','2006');
      signal.setAttribute('aria-live','off');
      const startMarker=element('span','cs-chrono-start-year','2006');
      const marker=element('span','cs-chrono-end','2046');
      const energy=element('span','cs-chrono-fever','FEVER · 0/10');
      const recall=host.querySelector('.cs-recall');
      recall.title='Rappel temporel';
      const options=element('details','cs-chrono-options');
      options.append(element('summary','cs-chrono-settings-label','Réglages'));
      const speeds=element('label','cs-chrono-setting','Vitesse');
      speedChoice=element('select','cs-chrono-speed');
      const qualities=element('label','cs-chrono-setting','Qualité');
      qualityChoice=element('select','cs-chrono-quality');
      function choices(select, values, active) {
        for(const [value,title] of values) {
          const option=element('option','',title);
          option.value=value;
          option.selected=value===active;
          select.append(option);
        }
      }
      choices(speedChoice,[['.75','Lente'],['1','Normale'],['1.35','Rapide']],'1');
      choices(qualityChoice,[['auto','Auto'],['high','Élevée'],['low','Économie']],'auto');
      speedChoice.onchange=()=>{ pace=Number(speedChoice.value); };
      qualityChoice.onchange=()=>{ quality=qualityChoice.value;scaleLimit=1;lastDraw=0; };
      speeds.append(speedChoice); qualities.append(qualityChoice);
      options.append(speeds,qualities);
      navigation.append(startMarker,timeline,marker,signal,energy,options);
      host.querySelector('.cs-readout').append(navigation);
      initialize();
    }

    function makeCaption(entry) {
      const node=element('article',`cs-chrono-card cs-chrono-style-${entry.caption}`);
      if(!entry.title) node.classList.add('cs-chrono-date-only');
      if(entry.id) node.dataset.csArchive=entry.id;
      const date=element('span','cs-chrono-date',String(entry.year));
      date.dataset.breakable='letters';
      date.dataset.csMaterial='energy';
      node.append(date);
      if(entry.title) {
        node.append(element('span','cs-chrono-kind',entry.source?'Archive historique':'Fiction prospective'));
        const title=element('h3','cs-chrono-title',entry.title);
        title.dataset.breakable='letters';
        title.dataset.csTitle=entry.id;
        title.dataset.csMaterial=entry.shape==='glass'?'glass':'energy';
        title.dataset.csReveal=`${entry.year} · ${entry.title} — ${entry.text}`;
        const desc=element('p','cs-chrono-description',entry.text);
        desc.dataset.breakable='block';
        node.append(title,desc);
      }
      scope.append(node);
      return {entry,node,layout:null,base:0};
    }

    function placement(entry, camera, base) {
      const [x,y]=path(entry.z);
      const offset=entry.title ? 2.85 : 2.60;
      const level=entry.title ? 1.60+(entry.caption-1)*1.03 : .2+(entry.caption-1)*1.25;
      const point=project(camera,x+entry.side*offset,y+level,entry.z);
      if(point.depth<3.6 || point.depth>33) return null;
      const k=clamp(15/point.depth,.46,1.58) * (camera.width<550?.90:1);
      const fade=clamp((33-point.depth)/9,0,1)*clamp((point.depth-3.6)/3.2,0,1);
      const origin=point.x-base*k*.5;
      const inset=entry.title ? Math.max(12,(camera.width-base*k)*.11) : 0;
      const aligned=clamp(origin,inset,Math.max(inset,camera.width-base*k-inset));
      const flyby=clamp((9-point.depth)/5.4,0,1)*camera.width*.44*entry.side;
      return {x:mix(aligned,origin,.55)+flyby,y:clamp(point.y,95,camera.height-165), k, fade};
    }

    function prepare(w,h) {
      const resize=width!==w || height!==h;
      if(!resize && sampleDistance===distance && live.size) return false;
      width=w;height=h;
      sampleDistance=distance;
      samples.clear();
      let changed=resize;
      const camera=cameraAt(distance,w,h,reduced.matches);
      const show=records.filter(entry=>entry.z-distance > 3 && entry.z-distance < 36);
      for(const entry of show) {
        if(!live.has(entry.key)) {
          live.set(entry.key,makeCaption(entry));
          changed=true;
        }
      }
      for(const item of live.values()) {
        if(!item.base || resize) item.base=item.node.offsetWidth;
        const placed=placement(item.entry,camera,item.base);
        item.layout=placed;
        const visible=Boolean(placed && placed.fade>.16);
        if(visible!==item.visible) {
          item.visible=visible;
          item.node.style.visibility=visible?'visible':'hidden';
          changed=true;
        }
        if(!placed) continue;
        item.node.style.transform=`translate(${placed.x}px,${placed.y}px) scale(${placed.k})`;
        item.node.style.opacity=placed.fade.toFixed(3);
        item.node.style.zIndex=String(Math.round(placed.k*100));
        if(placed.fade>.65 && item.entry.title) visited.add(item.entry.id);
      }
      return changed;
    }

    function captureTargets(targets) {
      for(const target of targets) {
        const node=target.element.closest('.cs-chrono-card');
        const item=node && live.get(node.dataset.csArchive || node.querySelector('.cs-chrono-date').textContent);
        if(!item?.layout) continue;
        const {x,y,k}=item.layout;
        target.chronoItem=item;
        target.chronoLocal={
          left:(target.left-x)/k,right:(target.right-x)/k,
          top:(target.top-y)/k,bottom:(target.bottom-y)/k
        };
      }
    }

    function bounds(local,placement) {
      return {
        left:placement.x+local.left*placement.k,right:placement.x+local.right*placement.k,
        top:placement.y+local.top*placement.k,bottom:placement.y+local.bottom*placement.k
      };
    }

    function updateTargets(targets) {
      for(let i=targets.length-1;i>=0;i--) {
        const target=targets[i],item=target.chronoItem;
        if(!item?.node.isConnected || !item.visible) {
          targets.splice(i,1);
        } else {
          Object.assign(target,bounds(target.chronoLocal,item.layout));
        }
      }
    }

    function projectTarget(target,seconds) {
      const item=target.chronoItem;
      if(!item?.layout || !item.visible) return null;
      if(seconds===0) return target;
      let sample=samples.get(seconds);
      if(!sample) {
        sample={ camera:cameraAt(sampleDistance+seconds*travelSpeed(),width,height,reduced.matches), rects:new Map() };
        samples.set(seconds,sample);
      }
      if(!sample.rects.has(item)) sample.rects.set(item,placement(item.entry,sample.camera,item.base));
      const position=sample.rects.get(item);
      return position && position.fade>=.16 ? bounds(target.chronoLocal,position) : null;
    }

    function frame(dt,state,isFever,hits,now) {
      if(dt>0 && lastSample) {
        const elapsed=now-lastSample;
        if(elapsed<260 && elapsed>0) {
          frameCount++;frameSum+=elapsed;sampleSum+=elapsed;
          if(frameCount%40===0) {
            if(quality==='auto' && sampleSum/40>21) scaleLimit=Math.max(.56,scaleLimit*.80);
            sampleSum=0;
          }
        }
      }
      lastSample=dt>0?now:0;
      const arrival=state==='arrival'||state==='finished';
      feverLight+=(Number(isFever)-feverLight)*(reduced.matches?1:.13);
      terminalLight+=(Number(arrival)-terminalLight)*(reduced.matches?1:.045);
      const software=world?.software;
      const dpr = quality === 'high' ? 1.5 : quality === 'low' ? .62 : (software ? .62 : 1.04) * scaleLimit;
      const drawInterval=quality==='low' ? 29 : quality==='auto' && software ? 30 : 0;
      const scale=Math.min(devicePixelRatio||1,dpr,Math.sqrt(1500000/Math.max(1,width*height)));
      const rw=Math.max(1,Math.round(width*scale)),rh=Math.max(1,Math.round(height*scale));
      if(canvas.width!==rw || canvas.height!==rh) {
        canvas.width=rw;canvas.height=rh;
      }
      const camera=cameraAt(distance,width,height,reduced.matches);
      if(world && now-lastDraw>=drawInterval) {
        canvas.hidden=!world.render(camera,records,reduced.matches?0:now/1000,feverLight,terminalLight,hits,quality);
        lastDraw=now;
      }
      if(arrival) scope.classList.add('cs-chrono-docked');
      else scope.classList.remove('cs-chrono-docked');
      const progress=distance/stride;
      const year=Math.min(lastYear,firstYear+Math.floor(progress));
      if(signal.textContent!==String(year)) signal.textContent=String(year);
      timeline.value=progress;
      if(dt>0) distance=Math.min(lastDistance,distance+dt*travelSpeed());
      const retired=[];
      for(const [key,item] of live) if(item.entry.z-distance<2.8) {
        retired.push(...item.node.querySelectorAll('[data-breakable]'));
        item.node.remove();live.delete(key);
      }
      return retired;
    }

    function hud(charge,active,cooldown,recall) {
      const current=active?'FEVER actif':cooldown?'FEVER · recharge':`FEVER · ${charge}/10`;
      const output=dialog.querySelector('.cs-chrono-fever');
      if(output.textContent!==current) output.textContent=current;
      const button=dialog.querySelector('.cs-recall');
      const caption=recall>=6?'Rappel prêt':`Rappel ${recall}/6`;
      if(button.textContent!==caption) button.textContent=caption;
    }

    function report(panel,recovered) {
      reportPanel?.remove();
      reportPanel=element('details','cs-chrono-report');
      reportPanel.open=true;
      const stats=element('p','cs-chrono-report-stats',
        `41 années traversées · ${visited.size} inventions découvertes`);
      const list=element('ul','cs-chrono-report-list');
      for(const archive of catalog) {
        const entry=element('li','cs-chrono-report-item');
        const title=element('strong','',`${archive.year} · ${archive.title}`);
        const desc=element('p','',`${archive.source?'Historique':'Fiction'} · ${recovered.has(archive.id)?'récupérée':'consultable'} — ${archive.text}`);
        entry.append(title,desc);
        if(archive.source) {
          const link=element('a','','Source');
          link.href=archive.source;
          link.target='_blank';
          link.rel='noopener noreferrer';
          entry.append(link);
        }
        list.append(entry);
      }
      reportPanel.append(element('summary','','Catalogue des archives'),stats,list);
      panel.append(reportPanel);
    }

    return {
      get scope(){return scope;},
      get complete(){return distance>=lastDistance;},
      get renderScale(){return world?.software ? .62 : 1; },
      get renderGame3D(){return quality==='high' || (quality==='auto' && !world?.software);},
      mount,prepare,frame,hud,projectTarget,captureTargets,updateTargets,report,
      reset() {
        distance=sampleDistance=feverLight=terminalLight=lastSample=frameSum=frameCount=sampleSum=lastDraw=0;
        scope.replaceChildren();
        live.clear();visited.clear();
        reportPanel?.remove();
      },
      destroy(){world?.destroy();},
      performance(){return { frames:frameCount,meanFps:frameSum?1000*frameCount/frameSum:0 }; }
    };
  }

  window.ChronoRail3D = Object.freeze({ create: createJourney });
  document.querySelector('#cs-chrono-start')?.addEventListener('click',()=>{
    if(!window.CasseSite.start({ chrono:createJourney() })) {
      alert('Chrono Rail 3D nécessite un navigateur récent compatible avec CSS Custom Highlight.');
    }
  });
})();
