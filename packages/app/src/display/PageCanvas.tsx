import type { Box, Point } from "@feed-reader/reader-engine";
import { type CSSProperties, type MouseEvent, type ReactNode, useEffect, useRef } from "react";
import classes from "./PageCanvas.module.css";

interface PageCanvasProps {
  label: string;
  image: ImageData;
  /** In image pixels, like the points given to onTap. Scrolled into view when it appears. */
  highlight?: Box;
  onTap?: (point: Point) => void;
  /** Shown on top of the image. */
  children?: ReactNode;
}

/** Keeps something at `box`, in image pixels, whatever size the image is shown at. */
export function placeOnImage(box: Box, image: ImageData): CSSProperties {
  return {
    left: `${(box.x / image.width) * 100}%`,
    top: `${(box.y / image.height) * 100}%`,
    width: `${(box.width / image.width) * 100}%`,
    height: `${(box.height / image.height) * 100}%`,
  };
}

function scrollToCenter(element: HTMLElement | null): void {
  element?.scrollIntoView({ block: "center" });
}

export function PageCanvas({ label, image, highlight, onTap, children }: PageCanvasProps) {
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
        data-tappable={onTap ? true : undefined}
        onClick={handleClick}
      />
      {highlight && (
        <div
          ref={scrollToCenter}
          className={classes.highlight}
          data-testid={`${label} highlight`}
          style={placeOnImage(highlight, image)}
        />
      )}
      {children}
    </div>
  );
}
