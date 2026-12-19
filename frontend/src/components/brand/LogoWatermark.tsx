export function LogoWatermark() {
  return (
    <div
      aria-hidden="true"
      className="pointer-events-none sticky top-0 z-0 h-0 w-full overflow-visible select-none"
    >
      <div className="flex h-[calc(100vh-5rem)] items-center justify-center">
        <img
          src="/firstgear-logo.jpg"
          alt=""
          className="h-auto w-[320px] max-w-none object-contain opacity-[0.17] sm:w-[520px] lg:w-[min(52vw,740px)]"
          style={{ clipPath: 'circle(46% at 50% 50%)' }}
        />
      </div>
    </div>
  )
}
