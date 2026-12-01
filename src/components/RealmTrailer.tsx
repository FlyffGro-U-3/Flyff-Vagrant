import { useState } from 'react';

const scenes = [
  { art:'acceso', title:'Vuela sobre Madrigal', text:'Cuatro mundos por descubrir' },
  { art:'viaje', title:'Elige tu camino', text:'Explora · Forja · Combate' },
  { art:'entrada', title:'Flyff Vagrant', text:'La aventura empieza aquí' },
];

export function RealmTrailer() {
  const [paused,setPaused]=useState(false);
  return <section className="realm-trailer" aria-label="Tráiler de Flyff Vagrant" data-paused={paused}>
    {scenes.map(({art,title,text},i)=><div key={art} className="realm-trailer-frame" aria-hidden="true"
      style={{animationDelay:`${i*6}s`,backgroundImage:`url(./flyff-vagrant/portadas/${art}.webp)`}}>
      <div className="realm-trailer-caption"><small>{text}</small><strong>{title}</strong></div>
    </div>)}
    <button className="realm-button realm-trailer-toggle" type="button" onClick={()=>setPaused(v=>!v)}>
      {paused?'Reproducir tráiler':'Pausar tráiler'}
    </button>
  </section>;
}
