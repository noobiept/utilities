import { clamp } from "../number/number.js";

/**
 * Detects collision between 2 boxes.
 */
export function boxBoxCollision(
    oneX: number,
    oneY: number,
    oneWidth: number,
    oneHeight: number,
    twoX: number,
    twoY: number,
    twoWidth: number,
    twoHeight: number
) {
    return !(
        oneY + oneHeight < twoY ||
        oneY > twoY + twoHeight ||
        oneX > twoX + twoWidth ||
        oneX + oneWidth < twoX
    );
}

/**
 * Detects collision between two circles.
 */
export function circleCircleCollision(
    x1: number,
    y1: number,
    radius1: number,
    x2: number,
    y2: number,
    radius2: number
) {
    const distX = x1 - x2;
    const distY = y1 - y2;

    if (
        Math.pow(distX, 2) + Math.pow(distY, 2) <=
        Math.pow(radius1 + radius2, 2)
    ) {
        return true;
    }

    return false;
}

/**
 * Detects collision between a circle and a point.
 */
export function circlePointCollision(
    circleX: number,
    circleY: number,
    circleRadius: number,
    pointX: number,
    pointY: number
) {
    const distanceX = circleX - pointX;
    const distanceY = circleY - pointY;

    // pythagoras
    const squareDistance = distanceX * distanceX + distanceY * distanceY;

    if (squareDistance <= circleRadius * circleRadius) {
        return true;
    }

    return false;
}

/**
 * Detects collision between a point and a box.
 */
export function pointBoxCollision(
    pointX: number,
    pointY: number,
    boxX: number,
    boxY: number,
    boxWidth: number,
    boxHeight: number
) {
    if (
        pointX < boxX ||
        pointX > boxX + boxWidth ||
        pointY < boxY ||
        pointY > boxY + boxHeight
    ) {
        return false;
    }

    return true;
}

/**
 * Detects collision between a circle and a box (touching counts as a collision, like with the other shapes).
 */
export function circleBoxCollision(
    circleX: number,
    circleY: number,
    circleRadius: number,
    boxX: number,
    boxY: number,
    boxWidth: number,
    boxHeight: number
) {
    // the point of the box that is closest to the circle's center (the center itself when it's inside the box)
    const closestX = clamp(circleX, boxX, boxX + boxWidth);
    const closestY = clamp(circleY, boxY, boxY + boxHeight);

    const distanceX = circleX - closestX;
    const distanceY = circleY - closestY;

    return (
        distanceX * distanceX + distanceY * distanceY <=
        circleRadius * circleRadius
    );
}
