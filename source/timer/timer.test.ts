import { describe, test, expect, vi, beforeEach, afterEach } from "vitest";
import { Timer } from "./timer.js";

// fake timers (which include 'performance.now()'), so the tests don't wait for real time and can't be thrown off by a busy machine
beforeEach(() => {
    vi.useFakeTimers();
});

afterEach(() => {
    vi.useRealTimers();
});

describe("Timer", () => {
    test("Validate arguments.", () => {
        // doesn't need an argument
        expect(new Timer()).toBeDefined();
    });

    test("without an argument.", () => {
        const timer = new Timer();

        expect(timer.getTimeString()).toBe("0 seconds");
        expect(timer.getTimeSeconds()).toBe(0);
    });

    test("with a given html element.", () => {
        const htmlElement = document.createElement("div");
        const timer = new Timer({
            updateElement: {
                element: htmlElement,
            },
        });

        // starting value of the timer (0 seconds)
        // starting time string (from the html element)
        expect(htmlElement.textContent).toBe("0 seconds");

        // starting time (from the timer object)
        expect(timer.getTimeString()).toBe("0 seconds");

        // 0 seconds
        expect(timer.getTimeSeconds()).toBe(0);
    });

    test("the default timer.", () => {
        const timer = new Timer();
        timer.start();

        vi.advanceTimersByTime(2000);
        expect(timer.getTimeSeconds()).toBe(2);
    });

    test("with a start value.", () => {
        const timer = new Timer();
        timer.start({ startValue: 5000 });

        expect(timer.getTimeSeconds()).toBe(5);
        expect(timer.getTimeString()).toBe("5 seconds");
    });

    test("with an end value.", () => {
        const timer = new Timer();
        const onEnd = vi.fn(() => {
            expect(timer.getTimeSeconds()).toBe(1);
        });

        timer.start({ endValue: 1000, onEnd });

        vi.advanceTimersByTime(1000);
        expect(onEnd).toHaveBeenCalledTimes(1);
        expect(timer.isActive()).toBe(false);
    });

    test("the 'tick' callback.", () => {
        expect.assertions(4);

        let count = 2;
        const interval = 100;
        const timer = new Timer();
        const onEnd = vi.fn(() => {
            expect(timer.getTimeSeconds()).toBe(0.4);
        });

        timer.start({
            startValue: count * interval,
            endValue: 4 * interval,
            onEnd,
            onTick: () => {
                // an interval has passed, check if its all correct
                count++;
                expect(timer.getTimeMilliseconds()).toBe(count * interval);
            },
            interval,
        });

        vi.advanceTimersByTime(2 * interval);
        expect(onEnd).toHaveBeenCalledTimes(1);
    });

    test("a count down timer.", () => {
        const timer = new Timer();
        const onEnd = vi.fn();

        timer.start({
            startValue: 700,
            endValue: 600,
            countDown: true,
            onEnd,
            interval: 100,
        });

        vi.advanceTimersByTime(100);
        expect(onEnd).toHaveBeenCalledTimes(1);
        expect(timer.getTimeSeconds()).toBe(0.6);
    });

    test("the 'add' method.", () => {
        const timer = new Timer();

        timer.start({ startValue: 5000 });
        expect(timer.getTimeSeconds()).toBe(5);
        expect(timer.getTimeMilliseconds()).toBe(5000);
        expect(timer.getTimeString()).toBe("5 seconds");

        timer.add(5000);
        expect(timer.getTimeSeconds()).toBe(10);
        expect(timer.getTimeMilliseconds()).toBe(10000);
        expect(timer.getTimeString()).toBe("10 seconds");
    });

    test("Start a timer that is already active.", () => {
        const timer = new Timer();
        const notCalled = vi.fn();
        const called = vi.fn();

        timer.start({ endValue: 100, onEnd: notCalled, interval: 100 });
        timer.start({ endValue: 200, onEnd: called, interval: 100 });

        vi.advanceTimersByTime(1000);
        expect(notCalled).not.toHaveBeenCalled();
        expect(called).toHaveBeenCalledTimes(1);
    });

    test("Resume a timer that is already active.", () => {
        const timer = new Timer();
        const called = vi.fn();

        timer.start({ endValue: 100, onEnd: called, interval: 100 });
        timer.resume(); // shouldn't have an impact (like a second interval, which would end it twice)

        vi.advanceTimersByTime(1000);
        expect(called).toHaveBeenCalledTimes(1);
    });

    test("Reset a timer.", () => {
        expect.assertions(8);

        document.body.textContent = "";

        const timer = new Timer({
            updateElement: {
                element: document.body,
            },
        });
        const onEnd = vi.fn();
        const onTick = vi.fn(() => {
            expect(timer.getTimeMilliseconds()).toBe(2000);
            expect(document.body.textContent).toBe("2 seconds");

            // we reset the timer before it reaches the end value
            timer.reset();
        });

        timer.start({
            startValue: 1000,
            endValue: 5000,
            onEnd: onEnd,
            onTick: onTick,
        });

        vi.advanceTimersByTime(1000);
        expect(timer.getTimeMilliseconds()).toBe(1000); // should go back to initial value
        expect(document.body.textContent).toBe("1 second");
        expect(timer.isActive()).toBe(false);

        // and it stays stopped
        vi.advanceTimersByTime(10000);
        expect(onTick).toHaveBeenCalledTimes(1);
        expect(onEnd).not.toHaveBeenCalled();
        expect(timer.getTimeMilliseconds()).toBe(1000);
    });

    test("Restart a timer.", () => {
        const timer = new Timer();
        const onTick = vi.fn();
        const onEnd = vi.fn();

        timer.start({
            startValue: 100,
            endValue: 300,
            onTick: onTick,
            onEnd: onEnd,
            interval: 100,
        });
        vi.advanceTimersByTime(100);
        expect(timer.getTimeSeconds()).toBe(0.2);

        // should still keep all the callbacks, etc
        timer.restart();
        expect(timer.getTimeSeconds()).toBe(0.1);

        vi.advanceTimersByTime(200);
        expect(onTick).toHaveBeenCalledTimes(3);
        expect(onEnd).toHaveBeenCalledTimes(1);
        expect(timer.getTimeSeconds()).toBe(0.3);
    });

    test("When the end value is less than the start (on a count up).", () => {
        const timer = new Timer();
        const interval = 100;
        const start = 200;
        const onEnd = vi.fn();

        timer.start({
            startValue: start,
            endValue: start - interval, // before the start
            interval: interval,
            onEnd: onEnd,
            countDown: false,
        });

        // should end right after the first tick
        vi.advanceTimersByTime(interval);
        expect(onEnd).toHaveBeenCalledTimes(1);
        expect(timer.getTimeMilliseconds()).toBe(start + interval);
    });

    test("When the end value higher than the start (on a count down).", () => {
        const timer = new Timer();
        const interval = 100;
        const start = 200;
        const onEnd = vi.fn();

        timer.start({
            startValue: start,
            endValue: start + interval, // after the start
            interval: interval,
            onEnd: onEnd,
            countDown: true,
        });

        // should end right after the first tick
        vi.advanceTimersByTime(interval);
        expect(onEnd).toHaveBeenCalledTimes(1);
        expect(timer.getTimeMilliseconds()).toBe(start - interval);
    });

    test("Stopping an active timer.", () => {
        expect.assertions(2);

        const timer = new Timer();
        const tick = vi.fn();

        timer.start({ onTick: tick });
        timer.stop();

        expect(tick).not.toHaveBeenCalled();
        expect(timer.isActive()).toBe(false);
    });

    test("The '.isActive()' method.", () => {
        expect.assertions(3);

        const timer = new Timer();

        expect(timer.isActive()).toBe(false);
        timer.start();
        expect(timer.isActive()).toBe(true);
        timer.stop();
        expect(timer.isActive()).toBe(false);
    });

    test("Calling '.stop()' on an already stopped timer.", () => {
        const timer = new Timer();

        expect(timer.isActive()).toBe(false);
        timer.stop();
        expect(timer.isActive()).toBe(false);
    });

    test("With an end value but without an end callback.", () => {
        const timer = new Timer();
        const tick = vi.fn(() => {
            expect(timer.getTimeMilliseconds()).toBe(100);
        });

        timer.start({
            endValue: 100,
            interval: 100,
            onTick: tick,
        });

        vi.advanceTimersByTime(1000);
        expect(tick).toHaveBeenCalledTimes(1);
        expect(timer.isActive()).toBe(false);
    });

    test("A count down timer that ticks a couple of times.", () => {
        const timer = new Timer();
        const tick = vi.fn();
        const end = vi.fn();

        timer.start({
            startValue: 200,
            endValue: 0,
            countDown: true,
            interval: 100,
            onTick: tick,
            onEnd: end,
        });

        vi.advanceTimersByTime(100);
        expect(end).not.toHaveBeenCalled();

        vi.advanceTimersByTime(100);
        expect(tick).toHaveBeenCalledTimes(2);
        expect(end).toHaveBeenCalledTimes(1);
        expect(timer.getTimeMilliseconds()).toBe(0);
    });

    test("Catches up with elapsed time (throttled/delayed ticks).", () => {
        let now = 0;
        const performanceNow = vi
            .spyOn(performance, "now")
            .mockImplementation(() => now);
        try {
            const timer = new Timer();
            timer.start(); // default 1 second interval

            // simulate delayed ticks: the elapsed time moves further than the timer callback schedule
            now = 2000;
            vi.advanceTimersByTime(1000);
            expect(timer.getTimeMilliseconds()).toBe(2000);

            now = 13000;
            vi.advanceTimersByTime(1000);
            expect(timer.getTimeMilliseconds()).toBe(13000);

            timer.stop();
        } finally {
            performanceNow.mockRestore();
        }
    });

    test("The timer uses a monotonic clock, not the system clock.", () => {
        const timer = new Timer();
        timer.start(); // default 1 second interval

        vi.advanceTimersByTime(2000);
        expect(timer.getTimeMilliseconds()).toBe(2000);

        // changing the system clock shouldn't change elapsed timer duration
        vi.setSystemTime(Date.now() + 10000);
        vi.advanceTimersByTime(1000);
        expect(timer.getTimeMilliseconds()).toBe(3000);

        timer.stop();
    });

    test("Delayed ticks clamp to the end value before updating/callbacks.", () => {
        let now = 0;
        const performanceNow = vi
            .spyOn(performance, "now")
            .mockImplementation(() => now);
        try {
            const element = document.createElement("div");
            const timer = new Timer({
                updateElement: {
                    element,
                },
            });
            const onTick = vi.fn(() => {
                expect(timer.getTimeMilliseconds()).toBe(5000);
                expect(element.textContent).toBe("5 seconds");
            });
            const onEnd = vi.fn(() => {
                expect(timer.getTimeMilliseconds()).toBe(5000);
                expect(element.textContent).toBe("5 seconds");
            });

            timer.start({
                endValue: 5000,
                onTick,
                onEnd,
            });

            now = 12000;
            vi.advanceTimersByTime(1000);

            expect(onTick).toHaveBeenCalledTimes(1);
            expect(onEnd).toHaveBeenCalledTimes(1);
            expect(timer.isActive()).toBe(false);
        } finally {
            performanceNow.mockRestore();
        }
    });

    test("Delayed countdown ticks clamp to the end value.", () => {
        let now = 0;
        const performanceNow = vi
            .spyOn(performance, "now")
            .mockImplementation(() => now);
        try {
            const timer = new Timer();
            const onEnd = vi.fn(() => {
                expect(timer.getTimeMilliseconds()).toBe(0);
            });

            timer.start({
                startValue: 5000,
                endValue: 0,
                countDown: true,
                onEnd,
            });

            now = 12000;
            vi.advanceTimersByTime(1000);

            expect(onEnd).toHaveBeenCalledTimes(1);
            expect(timer.getTimeMilliseconds()).toBe(0);
        } finally {
            performanceNow.mockRestore();
        }
    });

    test("The '.add()' method keeps working while the timer is active.", () => {
        const timer = new Timer();
        timer.start();

        vi.advanceTimersByTime(1000);
        expect(timer.getTimeMilliseconds()).toBe(1000);

        // the added time shouldn't be lost on the next tick
        timer.add(5000);
        expect(timer.getTimeMilliseconds()).toBe(6000);

        vi.advanceTimersByTime(1000);
        expect(timer.getTimeMilliseconds()).toBe(7000);
        timer.stop();
    });

    test("Different format options.", () => {
        const element = document.createElement("div");
        const timer = new Timer({
            updateElement: {
                element,
                format: {
                    format: "daytime",
                },
            },
        });
        expect(element.textContent).toBe("00:00:00");

        timer.start({ endValue: 1000 });
        vi.advanceTimersByTime(1000);
        expect(element.textContent).toBe("00:00:01");
    });

    test("An interval that isn't a positive number uses the default of 1 second (regression: the time became 'NaN').", () => {
        const timer = new Timer();
        const setInterval = vi.spyOn(window, "setInterval");

        try {
            // checked before advancing the time, the fake timers would go on forever with a 0 interval (if it came back)
            timer.start({ interval: 0 });
            expect(setInterval).toHaveBeenLastCalledWith(
                expect.any(Function),
                1000
            );
            vi.advanceTimersByTime(1000);
            expect(timer.getTimeMilliseconds()).toBe(1000);

            timer.start({ interval: -100 });
            expect(setInterval).toHaveBeenLastCalledWith(
                expect.any(Function),
                1000
            );
            vi.advanceTimersByTime(2000);
            expect(timer.getTimeMilliseconds()).toBe(2000);
            timer.stop();
        } finally {
            setInterval.mockRestore();
        }
    });

    describe("an interval longer than 'setInterval' takes (about 24.8 days)", () => {
        const interval = 30 * 24 * 60 * 60 * 1000; // 30 days

        test("Ticks once every interval, and ends like the others (regression: it ticked every millisecond, without the time moving).", () => {
            const onTick = vi.fn();
            const onEnd = vi.fn();
            const timer = new Timer();

            timer.start({ interval, onTick, endValue: 2 * interval, onEnd });

            vi.advanceTimersByTime(1000);
            expect(onTick).not.toHaveBeenCalled();

            vi.advanceTimersByTime(interval - 1000);
            expect(onTick).toHaveBeenCalledTimes(1);
            expect(timer.getTimeMilliseconds()).toBe(interval);

            vi.advanceTimersByTime(interval);
            expect(onTick).toHaveBeenCalledTimes(2);
            expect(onEnd).toHaveBeenCalledTimes(1);
            expect(timer.isActive()).toBe(false);
            expect(timer.getTimeMilliseconds()).toBe(2 * interval);

            // no more ticks once it ended
            vi.advanceTimersByTime(2 * interval);
            expect(onTick).toHaveBeenCalledTimes(2);
        });

        test("Stops ticking with 'stop()', and goes on with 'resume()'.", () => {
            const onTick = vi.fn();
            const timer = new Timer();

            timer.start({ interval, onTick });
            vi.advanceTimersByTime(interval / 2);
            timer.stop();

            vi.advanceTimersByTime(2 * interval);
            expect(onTick).not.toHaveBeenCalled();

            timer.resume();
            vi.advanceTimersByTime(interval);
            expect(onTick).toHaveBeenCalledTimes(1);
            expect(timer.getTimeMilliseconds()).toBe(interval);
            timer.stop();
        });
    });

    test("The '.add()' method updates the html element right away (regression: it waited for the next tick, so a stopped timer never showed it).", () => {
        const element = document.createElement("div");
        const timer = new Timer({ updateElement: { element } });

        timer.add(5000);
        expect(element.textContent).toBe("5 seconds");

        timer.start({ startValue: 1000 });
        timer.add(1000);
        expect(element.textContent).toBe("2 seconds");
        timer.stop();
    });

    test("The '.setUpdateFormat()' method updates the html element right away.", () => {
        const element = document.createElement("div");
        const timer = new Timer({ updateElement: { element } });

        timer.add(61000);
        expect(element.textContent).toBe("1 minute 1 second");

        timer.setUpdateFormat({ format: "daytime" });
        expect(element.textContent).toBe("00:01:01");

        timer.setUpdateFormat((timer) => `${timer.getTimeSeconds()}s`);
        expect(element.textContent).toBe("61s");

        // in another language
        timer.setUpdateFormat({ locale: "pt" });
        expect(element.textContent).toBe("1 minuto e 1 segundo");
    });

    test("custom format function.", () => {
        const element = document.createElement("div");
        new Timer({
            updateElement: {
                element,
                format: (timer) => {
                    return `# ${timer.getTimeSeconds()} #`;
                },
            },
        });

        expect(element.textContent).toBe("# 0 #");
    });
});
