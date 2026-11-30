// Final display pass: keep the original textures, emissive materials and UI colors.
export function GameColorGrade() {
  return <svg width="0" height="0" aria-hidden="true" style={{position:'absolute',pointerEvents:'none'}}>
    <defs><filter id="madrigal-grade" x="0%" y="0%" width="100%" height="100%" colorInterpolationFilters="sRGB">
      <feConvolveMatrix order="3" kernelMatrix="0 -.18 0 -.18 1.72 -.18 0 -.18 0" preserveAlpha="true" edgeMode="duplicate"/>
      <feColorMatrix type="hueRotate" values="-12"/>
      <feColorMatrix type="saturate" values="1.5"/>
      <feColorMatrix type="matrix" values="1.10 0 0 0 .013  0 .98 0 0 0  0 0 .91 0 .008  0 0 0 1 0"/>
      <feComponentTransfer>
        {(['R','G','B'] as const).map(channel=>{
          const Curve = ('feFunc'+channel) as 'feFuncR'|'feFuncG'|'feFuncB';
          return <Curve key={channel} type="table" tableValues="0 .055 .155 .285 .43 .60 .79 .955 1"/>;
        })}
      </feComponentTransfer>
    </filter></defs>
  </svg>;
}
