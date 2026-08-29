import { useState, useRef, useCallback, useEffect } from "react";
import { format } from "date-fns";
import { Sliders, Columns, Maximize2 } from "lucide-react";
import type { PatientPhoto } from "@shared/schema";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";

interface BeforeAfterSliderProps {
  beforePhoto: PatientPhoto;
  afterPhoto: PatientPhoto;
  patientName?: string;
}

function formatDate(dateStr: string) {
  try {
    return format(new Date(`${dateStr}T00:00:00`), "dd MMM yyyy");
  } catch {
    return dateStr;
  }
}

export function BeforeAfterSlider({ beforePhoto, afterPhoto, patientName }: BeforeAfterSliderProps) {
  const [sliderPosition, setSliderPosition] = useState(50);
  const [isDragging, setIsDragging] = useState(false);
  const [viewMode, setViewMode] = useState<"slider" | "split">("slider");
  const containerRef = useRef<HTMLDivElement>(null);

  const handleMove = useCallback((clientX: number) => {
    if (!containerRef.current) return;
    const rect = containerRef.current.getBoundingClientRect();
    const x = clientX - rect.left;
    let percentage = (x / rect.width) * 100;
    if (percentage < 0) percentage = 0;
    if (percentage > 100) percentage = 100;
    setSliderPosition(percentage);
  }, []);

  const handleTouchMove = useCallback(
    (e: TouchEvent) => {
      if (!isDragging) return;
      if (e.touches[0]) {
        handleMove(e.touches[0].clientX);
      }
    },
    [isDragging, handleMove]
  );

  const handleMouseMove = useCallback(
    (e: MouseEvent) => {
      if (!isDragging) return;
      handleMove(e.clientX);
    },
    [isDragging, handleMove]
  );

  const handleMouseUp = useCallback(() => {
    setIsDragging(false);
  }, []);

  useEffect(() => {
    if (isDragging) {
      window.addEventListener("mousemove", handleMouseMove);
      window.addEventListener("mouseup", handleMouseUp);
      window.addEventListener("touchmove", handleTouchMove);
      window.addEventListener("touchend", handleMouseUp);
    } else {
      window.removeEventListener("mousemove", handleMouseMove);
      window.removeEventListener("mouseup", handleMouseUp);
      window.removeEventListener("touchmove", handleTouchMove);
      window.removeEventListener("touchend", handleMouseUp);
    }
    return () => {
      window.removeEventListener("mousemove", handleMouseMove);
      window.removeEventListener("mouseup", handleMouseUp);
      window.removeEventListener("touchmove", handleTouchMove);
      window.removeEventListener("touchend", handleMouseUp);
    };
  }, [isDragging, handleMouseMove, handleMouseUp, handleTouchMove]);

  return (
    <div className="space-y-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <Badge variant="outline" className="bg-amber-500/10 text-amber-700 dark:text-amber-400 border-amber-300">
            BEFORE: {formatDate(beforePhoto.capturedAt)}
          </Badge>
          <span className="text-muted-foreground text-xs">vs</span>
          <Badge variant="outline" className="bg-emerald-500/10 text-emerald-700 dark:text-emerald-400 border-emerald-300">
            AFTER: {formatDate(afterPhoto.capturedAt)}
          </Badge>
        </div>
        <div className="flex items-center gap-1 rounded-lg border bg-muted/40 p-1">
          <Button
            type="button"
            size="sm"
            variant={viewMode === "slider" ? "secondary" : "ghost"}
            className="h-7 px-2 text-xs"
            onClick={() => setViewMode("slider")}
          >
            <Sliders className="mr-1.5 h-3.5 w-3.5" />
            Interactive Slider
          </Button>
          <Button
            type="button"
            size="sm"
            variant={viewMode === "split" ? "secondary" : "ghost"}
            className="h-7 px-2 text-xs"
            onClick={() => setViewMode("split")}
          >
            <Columns className="mr-1.5 h-3.5 w-3.5" />
            Side-by-Side
          </Button>
        </div>
      </div>

      {viewMode === "slider" ? (
        <div
          ref={containerRef}
          className="relative aspect-[4/3] w-full select-none overflow-hidden rounded-xl border bg-black shadow-md cursor-ew-resize touch-none"
          onMouseDown={(e) => {
            setIsDragging(true);
            handleMove(e.clientX);
          }}
          onTouchStart={(e) => {
            setIsDragging(true);
            if (e.touches[0]) handleMove(e.touches[0].clientX);
          }}
        >
          {/* AFTER Image (Background full) */}
          <img
            src={afterPhoto.url}
            alt="After treatment photo"
            className="absolute inset-0 h-full w-full object-contain pointer-events-none"
          />

          <div className="absolute top-3 right-3 z-10 rounded-md bg-black/70 px-2.5 py-1 text-xs font-semibold text-white backdrop-blur">
            AFTER ({formatDate(afterPhoto.capturedAt)})
          </div>

          {/* BEFORE Image (Clipped overlay) */}
          <div
            className="absolute inset-0 overflow-hidden pointer-events-none"
            style={{ width: `${sliderPosition}%` }}
          >
            <img
              src={beforePhoto.url}
              alt="Before treatment photo"
              className="absolute inset-0 h-full w-full object-contain max-w-none"
              style={{
                width: containerRef.current ? `${containerRef.current.clientWidth}px` : "100%",
              }}
            />
            <div className="absolute top-3 left-3 z-10 rounded-md bg-black/70 px-2.5 py-1 text-xs font-semibold text-white backdrop-blur">
              BEFORE ({formatDate(beforePhoto.capturedAt)})
            </div>
          </div>

          {/* Slider Line & Drag Handle */}
          <div
            className="absolute bottom-0 top-0 z-20 w-0.5 bg-white shadow-[0_0_10px_rgba(0,0,0,0.5)]"
            style={{ left: `${sliderPosition}%` }}
          >
            <div className="absolute top-1/2 -left-4 -translate-y-1/2 flex h-8 w-8 items-center justify-center rounded-full bg-white text-slate-900 shadow-lg border border-slate-200">
              <Sliders className="h-4 w-4 rotate-90 text-slate-800" />
            </div>
          </div>
        </div>
      ) : (
        <div className="grid grid-cols-2 gap-3">
          <div className="relative overflow-hidden rounded-xl border bg-muted/30">
            <div className="flex items-center justify-between border-b bg-amber-500/10 px-3 py-1.5 text-xs font-semibold text-amber-800 dark:text-amber-300">
              <span>BEFORE</span>
              <span className="text-[11px] font-normal">{formatDate(beforePhoto.capturedAt)}</span>
            </div>
            <a href={beforePhoto.url} target="_blank" rel="noreferrer" className="block">
              <img
                src={beforePhoto.url}
                alt="Before photo"
                className="aspect-[4/3] w-full object-contain"
              />
            </a>
          </div>
          <div className="relative overflow-hidden rounded-xl border bg-muted/30">
            <div className="flex items-center justify-between border-b bg-emerald-500/10 px-3 py-1.5 text-xs font-semibold text-emerald-800 dark:text-emerald-300">
              <span>AFTER</span>
              <span className="text-[11px] font-normal">{formatDate(afterPhoto.capturedAt)}</span>
            </div>
            <a href={afterPhoto.url} target="_blank" rel="noreferrer" className="block">
              <img
                src={afterPhoto.url}
                alt="After photo"
                className="aspect-[4/3] w-full object-contain"
              />
            </a>
          </div>
        </div>
      )}
    </div>
  );
}
