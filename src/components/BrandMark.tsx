export function BrandMark({ size = 24 }: { size?: number }) {
  return (
    <img
      src="/disrupt-mark.svg"
      width={size}
      height={size}
      alt=""
      aria-hidden="true"
      draggable={false}
      className="brand-mark"
    />
  )
}
