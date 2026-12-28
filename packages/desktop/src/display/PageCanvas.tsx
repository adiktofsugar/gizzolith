import type { Box, Point } from "@feed-reader/reader-engine";
import { type MouseEvent, useEffect, useRef } from "react";
import classes from "./PageCanvas.module.css";

interface PageCanvasProps {
  label: string;
  image: ImageData;
  /** In image pixels, like the points given to onTap. Scrolled into view when it appears. */
  highlight?: Box;
  onTap?: (point: Point) => void;
}

function scrollToCenter(element: HTMLElement | null): void {
  element?.scrollIntoView({ block: "center" });
}

export function PageCanvas({ label, image, highlight, onTap }: PageCanvasProps) {
  const canvasRef = useRef<HTMLCanvasElement>(null);

  useEffect(() => {
    canvasRef.current?.getContext("2d")?.putImageData(image, 0, 0);
  }, [image]);

  const handleClick = (event: MouseEvent<HTMLCanvasElement>) => {
    const shown = event.currentTarget.getBoundingClientRect();
    const pixelsPerCssPixel = image.width / shown.width;
    const x = (event.clientX - shown.left) * pixelsPerCssPixel;
    const y = (event.clientY - shown.top) * pixelsPerCssPixel;
    onTap?.({ x, y });
  };

  return (
    <div className={classes.page}>
      <canvas
        ref={canvasRef}
        role="img"
        aria-label={label}
        className={classes.canvas}
        width={image.width}
        height={image.height}
        onClick={handleClick}
      />
      {highlight && (
        <div
          ref={scrollToCenter}
          className={classes.highlight}
          data-testid={`${label} highlight`}
          style={{
            left: `${(highlight.x / image.width) * 100}%`,
            top: `${(highlight.y / image.height) * 100}%`,
            width: `${(highlight.width / image.width) * 100}%`,
            height: `${(highlight.height / image.height) * 100}%`,
          }}
        />
      )}
    </div>
  );
}
