export function LogoWatermark() {
  return (
    <div
      aria-hidden="true"
      className="pointer-events-none sticky top-0 z-0 h-0 w-full overflow-visible select-none"
    >
      <div className="flex h-[calc(100vh-5rem)] items-center justify-center">
        <img
          src="/firstgear-logo-watermark.png"
          alt=""
          className="h-auto w-[340px] max-w-none object-contain opacity-[0.28] sm:w-[560px] lg:w-[min(56vw,800px)]"
        />
      </div>
    </div>
  )
}
