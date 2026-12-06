import { describe, test, expect } from "vitest";
import fc from "fast-check";
import {
    boxBoxCollision,
    circleBoxCollision,
    circleCircleCollision,
    circlePointCollision,
    pointBoxCollision,
} from "./collision_detection.js";

describe("boxBoxCollision", () => {
    test("with valid arguments.", () => {
        // doesn't collide
        let result = boxBoxCollision(0, 0, 1, 1, 2, 2, 1, 1);
        expect(result).toBe(false);

        // boxes touching
        result = boxBoxCollision(0, 0, 2, 1, 2, 0, 1, 4);
        expect(result).toBe(true);

        // one box inside the other
        result = boxBoxCollision(0, 0, 2, 2, 0, 0, 1, 1);
        expect(result).toBe(true);
    });
});

describe("circleCircleCollision", () => {
    test("with valid arguments.", () => {
        // no collision
        let result = circleCircleCollision(0, 0, 2, 5, 5, 2);
        expect(result).toBe(false);

        // start of the collision
        result = circleCircleCollision(0, 0, 2, 4, 0, 2);
        expect(result).toBe(true);

        // second circle inside the first
        result = circleCircleCollision(0, 0, 4, 0, 0, 2);
        expect(result).toBe(true);
    });
});

describe("circlePointCollision", () => {
    test("with valid arguments.", () => {
        // no collision
        let result = circlePointCollision(0, 0, 4, 5, 5);
        expect(result).toBe(false);

        // point on the border of the circle
        result = circlePointCollision(0, 0, 4, 4, 0);
        expect(result).toBe(true);

        // point inside the circle
        result = circlePointCollision(0, 0, 4, 0, 0);
        expect(result).toBe(true);
    });
});

describe("pointBoxCollision", () => {
    test("with valid arguments.", () => {
        // no collision
        let result = pointBoxCollision(0, 0, 2, 2, 10, 10);
        expect(result).toBe(false);

        // point on the border of the box
        result = pointBoxCollision(10, 5, 0, 0, 10, 10);
        expect(result).toBe(true);

        // point inside the box
        result = pointBoxCollision(0, 0, -2, -2, 4, 4);
        expect(result).toBe(true);

        // point inside the box
        result = pointBoxCollision(2, 5, 0, 0, 10, 10);
        expect(result).toBe(true);
    });
});

describe("circleBoxCollision", () => {
    // a box from (10, 10) to (30, 20)
    const box = [10, 10, 20, 10] as const;

    test("No collision.", () => {
        expect(circleBoxCollision(0, 0, 5, ...box)).toBe(false);
        expect(circleBoxCollision(20, 30, 5, ...box)).toBe(false);

        // close to a corner, within the box's bounds in each direction but not in the circle
        expect(circleBoxCollision(6, 6, 5, ...box)).toBe(false);
    });

    test("Touching a side or a corner counts as a collision.", () => {
        expect(circleBoxCollision(5, 15, 5, ...box)).toBe(true);
        expect(circleBoxCollision(20, 25, 5, ...box)).toBe(true);
        expect(circleBoxCollision(33, 24, 5, ...box)).toBe(true); // the corner (30, 20) is 5 away
    });

    test("Overlapping, with the center inside the box, or the box inside the circle.", () => {
        expect(circleBoxCollision(8, 15, 5, ...box)).toBe(true);
        expect(circleBoxCollision(20, 15, 1, ...box)).toBe(true);
        expect(circleBoxCollision(20, 15, 100, ...box)).toBe(true);
    });
});

describe("properties", () => {
    const coordinate = fc.integer({ min: -100, max: 100 });
    const size = fc.integer({ min: 0, max: 50 });

    test("'circleBoxCollision' agrees with the other collision functions.", () => {
        fc.assert(
            fc.property(
                coordinate,
                coordinate,
                size,
                coordinate,
                coordinate,
                size,
                size,
                (circleX, circleY, radius, boxX, boxY, boxWidth, boxHeight) => {
                    const box = [boxX, boxY, boxWidth, boxHeight] as const;
                    const collides = circleBoxCollision(
                        circleX,
                        circleY,
                        radius,
                        ...box
                    );
                    const corners = [
                        [boxX, boxY],
                        [boxX + boxWidth, boxY],
                        [boxX, boxY + boxHeight],
                        [boxX + boxWidth, boxY + boxHeight],
                    ];

                    // a circle with no radius is a point
                    expect(
                        circleBoxCollision(circleX, circleY, 0, ...box)
                    ).toBe(pointBoxCollision(circleX, circleY, ...box));

                    // its center is in the box, or a corner of the box is in the circle
                    if (
                        pointBoxCollision(circleX, circleY, ...box) ||
                        corners.some(([x, y]) =>
                            circlePointCollision(circleX, circleY, radius, x, y)
                        )
                    ) {
                        expect(collides).toBe(true);
                    }

                    // the box around the circle doesn't touch the box
                    if (
                        !boxBoxCollision(
                            circleX - radius,
                            circleY - radius,
                            2 * radius,
                            2 * radius,
                            ...box
                        )
                    ) {
                        expect(collides).toBe(false);
                    }

                    // a larger circle collides as well
                    if (collides) {
                        expect(
                            circleBoxCollision(
                                circleX,
                                circleY,
                                radius + 1,
                                ...box
                            )
                        ).toBe(true);
                    }
                }
            )
        );
    });
});
