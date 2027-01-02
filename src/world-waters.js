import * as THREE from 'three'

// Reuse the terrain's triangles and heights. The rasterizer cuts the water
// plane against the actual banks and the interpolated depth colours the shallows.
export function estuary(scene, grid, level, noise, direction, time, weather, dusk, night) {
  const material = new THREE.ShaderMaterial({
    uniforms: {
      level: { value: level },
      ripple: { value: noise },
      sunlight: { value: direction },
      clock: time,
      weather,
      dusk,
      night,
      haze: { value: scene.fog.color },
      density: { value: scene.fog.density },
    },
    vertexShader: `
      uniform float level;
      varying vec3 surface;
      varying float depth;
      void main() {
        surface=vec3(position.x,level,position.z);
        depth=level-position.y;
        gl_Position=projectionMatrix*viewMatrix*vec4(surface,1.);
      }
    `,
    fragmentShader: `
      uniform sampler2D ripple;
      uniform float clock, weather, density, dusk, night;
      uniform vec3 sunlight, haze;
      varying vec3 surface;
      varying float depth;
      void main(){
        vec3 eye=cameraPosition-surface;
        float range=length(eye);
        vec3 v=normalize(eye);
        vec2 p=surface.xz;
        vec2 current=texture2D(ripple,p*vec2(.019,.046)+clock*vec2(.004,.012)).xy-.5;
        vec2 chop=texture2D(ripple,p*vec2(.007,.015)-clock*vec2(.002,.003)).zw-.5;
        vec2 gradient=(current*.14+chop*.24)*(1.+weather*.8);
        vec3 n=normalize(vec3(gradient.x,1.,gradient.y));
        vec3 sky=mix(haze,vec3(.055,.175,.28)*(1.-dusk*.56-night*.9),clamp(dot(n,v)*1.8,0.,1.));
        float glint=pow(max(0.,dot(reflect(-sunlight,n),v)),148.);
        float fresnel=.058+.942*pow(1.-clamp(dot(n,v),0.,1.),4.);
        vec3 channel=mix(vec3(.114,.129,.072),vec3(.019,.061,.061),smoothstep(.0,.93,depth));
        channel*=1.-dusk*.73-night*.88;
        vec3 c=mix(channel,sky*.58,.15+.79*fresnel);
        c+=mix(vec3(1.,.88,.59),vec3(.51,.74,1.),night)*glint*(1.7-1.08*dusk-1.43*night)*(1.-.9*weather);
        float wash=1.-smoothstep(.06,.27,depth+chop.x*.09);
        c+=haze*wash*smoothstep(-.13,.37,current.y+chop.y)*.36;
        float fog=1.-exp(-range*range*density*density);
        // L'alpha transmet la part miroir aux reflets du profil Cinéma.
        gl_FragColor=vec4(mix(c,haze,fog),.16+.84*fog);
        #include <colorspace_fragment>
      }
    `,
  })
  const water = new THREE.Mesh(grid, material)
  water.name = 'Canaux de l’estuaire'
  water.frustumCulled = false
  water.renderOrder = 22
  scene.add(water)
  return (visible) => {
    material.uniforms.density.value = scene.fog.density
    water.visible = visible
  }
}
