import { useEffect, useRef, useState } from 'react'
import { ChevronLeft, ChevronRight, Minus, Plus, X } from 'lucide-react'
import type { ApiPlaceMenuImage } from '#/api/places/types'
import { Button } from '#/components/ui/button'
import {
  Dialog,
  DialogClose,
  DialogContent,
  DialogHeader,
  DialogTitle,
} from '#/components/ui/dialog'
import { cn } from '#/lib/utils'

export type MenuDialogProps = {
  open: boolean
  pages: ApiPlaceMenuImage[]
  placeName: string
  onOpenChange: (open: boolean) => void
}

// Zoom 1 fits the page to the screen width; the guest zooms in when the print
// is small. The screenshots of a menu are usually A4, so this matters.
const MIN_ZOOM = 1
const MAX_ZOOM = 4
// A swipe must clear this many pixels and be more horizontal than vertical, so
// panning a zoomed page or scrolling a long one never turns the page.
const SWIPE_MIN_X = 50
// A double tap is two taps close in time and place. The first one already
// toggles the zoom, so the second is dropped instead of undoing it. Without
// this a double tap (the usual way to zoom a page on a phone) looked broken:
// it zoomed in and straight back out.
const DOUBLE_TAP_MS = 320
const DOUBLE_TAP_SLOP_PX = 32
// Two fingers closer than this never count as a pinch.
const PINCH_MIN_SPAN_PX = 12

const clampZoom = (value: number) =>
  Math.min(MAX_ZOOM, Math.max(MIN_ZOOM, value))

const touchSpan = (touches: { clientX: number; clientY: number }[]) =>
  Math.hypot(
    touches[0].clientX - touches[1].clientX,
    touches[0].clientY - touches[1].clientY,
  )

export const MenuDialog: React.FC<MenuDialogProps> = ({
  open,
  pages,
  placeName,
  onOpenChange,
}) => {
  const [index, setIndex] = useState(0)
  const [zoom, setZoom] = useState(MIN_ZOOM)
  const touchStart = useRef<{ x: number; y: number } | null>(null)
  // A swipe or a pinch ends with a click on most touch browsers; this drops that
  // one click so the page does not turn or zoom again. It expires by itself, so
  // a gesture that produces no click cannot eat the next real tap.
  const swallowClickUntil = useRef(0)
  // The zoom level captured when the two fingers landed, so every pinch move
  // scales from the start instead of drifting.
  const pinchStart = useRef<{ span: number; zoom: number } | null>(null)
  const lastTap = useRef<{ at: number; x: number; y: number } | null>(null)

  // Each open starts on the first page, fitted to the screen.
  useEffect(() => {
    if (open) {
      setIndex(0)
      setZoom(MIN_ZOOM)
      pinchStart.current = null
      lastTap.current = null
    }
  }, [open])

  useEffect(() => {
    if (!open) return
    const onKey = (event: KeyboardEvent) => {
      if (event.key === 'ArrowRight') goTo(index + 1)
      if (event.key === 'ArrowLeft') goTo(index - 1)
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [open, index, pages.length])

  function goTo(next: number) {
    setZoom(MIN_ZOOM)
    setIndex(((next % pages.length) + pages.length) % pages.length)
  }

  // A tap is a page turn on the left or right third of the viewer, and a zoom
  // toggle in the middle. It sits on the whole viewer, not the image, so a tap
  // in the empty space around a short page still works. A zoomed page just fits
  // again on any tap.
  const handlePageClick = (event: React.MouseEvent<HTMLDivElement>) => {
    if (Date.now() < swallowClickUntil.current) {
      swallowClickUntil.current = 0
      return
    }
    const rect = event.currentTarget.getBoundingClientRect()
    const ratio = (event.clientX - rect.left) / rect.width
    const isCenter = ratio >= 0.33 && ratio <= 0.67

    if (!isCenter) {
      if (zoom > MIN_ZOOM) {
        setZoom(MIN_ZOOM)
        return
      }
      if (!hasPages) return
      goTo(ratio < 0.33 ? index - 1 : index + 1)
      return
    }

    const previous = lastTap.current
    const now = Date.now()
    const isSecondTap =
      previous !== null &&
      now - previous.at <= DOUBLE_TAP_MS &&
      Math.abs(event.clientX - previous.x) <= DOUBLE_TAP_SLOP_PX &&
      Math.abs(event.clientY - previous.y) <= DOUBLE_TAP_SLOP_PX
    if (isSecondTap) {
      // The first tap of this double tap already toggled the zoom.
      lastTap.current = null
      return
    }
    lastTap.current = { at: now, x: event.clientX, y: event.clientY }
    setZoom((current) => (current > MIN_ZOOM ? MIN_ZOOM : 2))
  }

  const startPinch = (touches: React.TouchList | Touch[]) => {
    if (touches.length < 2) return
    const span = touchSpan([touches[0], touches[1]])
    if (span < PINCH_MIN_SPAN_PX) return
    pinchStart.current = { span, zoom }
    // A pinch is never a page swipe, and it must not leave a tap behind.
    touchStart.current = null
    swallowClickUntil.current = Date.now() + DOUBLE_TAP_MS
  }

  if (pages.length === 0) return null
  const page = pages[Math.min(index, pages.length - 1)]
  const hasPages = pages.length > 1

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent
        showCloseButton={false}
        className="flex h-[94vh] w-[calc(100%-1rem)] max-w-[95vw] flex-col gap-2 p-2 sm:max-w-3xl"
      >
        <DialogHeader className="flex-row items-center justify-between gap-2">
          <DialogTitle className="text-base">Menu {placeName}</DialogTitle>
          <DialogClose
            render={<Button variant="ghost" size="icon-sm" />}
            aria-label="Zamknij"
          >
            <X className="size-5" />
          </DialogClose>
        </DialogHeader>

        <div className="relative min-h-0 flex-1">
          <div
            // touch-pan-x/y keeps the browser from zooming the whole page on a
            // pinch or double tap, so every gesture lands on the menu itself.
            className="flex h-full touch-pan-x touch-pan-y overflow-auto overscroll-contain rounded-md bg-muted"
            onClick={handlePageClick}
            onTouchStart={(event) => {
              if (event.touches.length > 1) {
                startPinch(event.touches)
                return
              }
              const touch = event.touches[0]
              touchStart.current = { x: touch.clientX, y: touch.clientY }
            }}
            onTouchMove={(event) => {
              if (event.touches.length < 2) return
              if (!pinchStart.current) startPinch(event.touches)
              const start = pinchStart.current
              if (!start) return
              if (event.cancelable) event.preventDefault()
              setZoom(clampZoom(start.zoom * (touchSpan([event.touches[0], event.touches[1]]) / start.span)))
            }}
            onTouchEnd={(event) => {
              if (pinchStart.current) {
                if (event.touches.length === 0) pinchStart.current = null
                return
              }
              const start = touchStart.current
              touchStart.current = null
              // A zoomed page pans sideways, so a swipe only turns the page at
              // the fitted zoom.
              if (!start || zoom > MIN_ZOOM || !hasPages) return
              const touch = event.changedTouches[0]
              const dx = touch.clientX - start.x
              const dy = touch.clientY - start.y
              if (Math.abs(dx) < SWIPE_MIN_X) return
              if (Math.abs(dx) < Math.abs(dy)) return
              swallowClickUntil.current = Date.now() + DOUBLE_TAP_MS
              goTo(dx > 0 ? index - 1 : index + 1)
            }}
            onTouchCancel={() => {
              pinchStart.current = null
              touchStart.current = null
            }}
          >
            <img
              key={page.id}
              src={page.url}
              alt={`Menu ${placeName}, strona ${index + 1}`}
              // m-auto centres a page shorter or narrower than the viewer while
              // keeping both edges reachable once it is zoomed. shrink-0 is what
              // makes the zoom real: the viewer is a flex container, so a
              // percentage width is otherwise shrunk back to the frame on Gecko
              // and the image never grows.
              className={
                zoom === MIN_ZOOM
                  ? 'm-auto block w-full shrink-0'
                  : 'm-auto block max-w-none shrink-0'
              }
              style={zoom === MIN_ZOOM ? undefined : { width: `${zoom * 100}%` }}
              decoding="async"
              fetchPriority="high"
            />
          </div>

          {hasPages && (
            // Pure decoration: the whole left or right third of the page turns,
            // so the arrows never take a tap. Keyboard users use the arrow keys.
            <div className="pointer-events-none absolute inset-0 flex items-center justify-between px-2">
              <Button
                variant="secondary"
                size="icon"
                aria-hidden
                tabIndex={-1}
                className={cn(
                  'rounded-full opacity-80 shadow-md',
                  'transition-none active:not-aria-[haspopup]:translate-y-0',
                )}
                onClick={() => goTo(index - 1)}
              >
                <ChevronLeft className="size-6" />
              </Button>
              <Button
                variant="secondary"
                size="icon"
                aria-hidden
                tabIndex={-1}
                className={cn(
                  'rounded-full opacity-80 shadow-md',
                  'transition-none active:not-aria-[haspopup]:translate-y-0',
                )}
                onClick={() => goTo(index + 1)}
              >
                <ChevronRight className="size-6" />
              </Button>
            </div>
          )}
        </div>

        <div className="flex items-center justify-center gap-1">
          <Button
            variant="ghost"
            size="icon-sm"
            aria-label="Pomniejsz"
            disabled={zoom <= MIN_ZOOM}
            onClick={() => setZoom((current) => clampZoom(current - 1))}
          >
            <Minus />
          </Button>
          <span className="min-w-12 text-center text-sm tabular-nums">
            {index + 1}/{pages.length}
          </span>
          <Button
            variant="ghost"
            size="icon-sm"
            aria-label="Powiększ"
            disabled={zoom >= MAX_ZOOM}
            onClick={() => setZoom((current) => clampZoom(current + 1))}
          >
            <Plus />
          </Button>
        </div>
      </DialogContent>
    </Dialog>
  )
}
