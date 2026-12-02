import { lerp, clamp, mapRange, Easing } from "../build/index.js";

const BALL_RADIUS = 15;
const DURATION = 1500; // milliseconds
const PAUSE = 500; // milliseconds, at the end before starting again

window.onload = function () {
    const canvas = document.querySelector("#EasingCanvas");
    const select = document.querySelector("#EasingName");

    Object.keys(Easing).forEach((name) => {
        select.add(new Option(name, name, false, name === "quadOut"));
    });

    let start = performance.now();

    // start again with the other function
    select.onchange = () => {
        start = performance.now();
    };

    const frame = (now) => {
        const elapsed = (now - start) % (DURATION + PAUSE);

        draw(canvas, Easing[select.value], clamp(elapsed / DURATION, 0, 1));
        requestAnimationFrame(frame);
    };
    requestAnimationFrame(frame);
};

/**
 * Draw the curve of the easing function, the point at 'progress' on it, and a ball that moves with it below.
 */
function draw(canvas, ease, progress) {
    const context = canvas.getContext("2d");
    const margin = 20;
    const left = margin;
    const right = canvas.width - margin;
    const plotBottom = canvas.height - 80;
    const plotTop = margin;
    const ballY = canvas.height - 35;
    // the values from -0.5 to 1.5, for the ones that go past the start/end
    const toY = (value) => mapRange(value, -0.5, 1.5, plotBottom, plotTop);
    const toX = (t) => lerp(left, right, t);
    const toBallX = (value) => mapRange(value, -0.5, 1.5, left, right);

    context.clearRect(0, 0, canvas.width, canvas.height);

    // the start and end values (on the plot, and where the ball starts/ends)
    context.strokeStyle = "#ccc";
    context.beginPath();
    [0, 1].forEach((value) => {
        context.moveTo(left, toY(value));
        context.lineTo(right, toY(value));
        context.moveTo(toBallX(value), ballY - BALL_RADIUS - 5);
        context.lineTo(toBallX(value), ballY + BALL_RADIUS + 5);
    });
    context.stroke();

    context.strokeStyle = "#333";
    context.beginPath();
    for (let i = 0; i <= 200; i++) {
        const t = i / 200;
        context[i === 0 ? "moveTo" : "lineTo"](toX(t), toY(ease(t)));
    }
    context.stroke();

    const value = ease(progress);
    context.fillStyle = "#e0533d";
    context.beginPath();
    context.arc(toX(progress), toY(value), 5, 0, Math.PI * 2);
    context.fill();

    context.fillStyle = "#3d7be0";
    context.beginPath();
    context.arc(toBallX(value), ballY, BALL_RADIUS, 0, Math.PI * 2);
    context.fill();
}
