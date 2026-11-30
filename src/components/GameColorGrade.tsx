// Final display pass: keep the original textures, emissive materials and UI colors.
export function GameColorGrade() {
  return <svg width="0" height="0" aria-hidden="true" style={{position:'absolute',pointerEvents:'none'}}>
    <defs><filter id="madrigal-grade" x="0%" y="0%" width="100%" height="100%" colorInterpolationFilters="sRGB">
      <feColorMatrix type="hueRotate" values="-4"/>
      <feColorMatrix type="saturate" values="1.19"/>
      <feColorMatrix type="matrix" values="1.04 0 0 0 .010  0 1.00 0 0 0  0 0 .98 0 .007  0 0 0 1 0"/>
      <feComponentTransfer>
        {(['R','G','B'] as const).map(channel=>{
          const Curve = ('feFunc'+channel) as 'feFuncR'|'feFuncG'|'feFuncB';
          return <Curve key={channel} type="table" tableValues="0 .080 .206 .345 .50 .65 .79 .910 1"/>;
        })}
      </feComponentTransfer>
    </filter></defs>
  </svg>;
}
