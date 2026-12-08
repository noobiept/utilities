import { Preload } from "../build/index.js";

window.onload = async () => {
    const preload = new Preload();

    // the paths are relative to the page
    const { failedIds } = await preload.loadManifest([
        { id: "json", path: "assets/test.json" },
        { id: "json2", path: "assets/json_without_ext", type: "json" },
        { id: "image", path: "assets/image.png" },
        { id: "text", path: "assets/text.txt" },
        { id: "audio-mp3", path: "assets/scumm_bar.mp3" },
        { id: "audio-ogg", path: "assets/space_ship_1.ogg" },
    ]);

    if (failedIds.length > 0) {
        console.warn("Failed to load:", failedIds);
    }

    const json = preload.getJson("json");
    const json2 = preload.getJson("json2");
    const image = preload.getImage("image");
    const text = preload.getText("text");
    const audioMp3 = preload.getAudio("audio-mp3");
    const audioOgg = preload.getAudio("audio-ogg");

    document.getElementById("Json").textContent =
        `${json?.ok} / ${json2?.nice}`;
    document.getElementById("Text").textContent = text ?? "";

    if (image) {
        document.getElementById("Image").appendChild(image);
    }

    if (audioMp3) {
        audioMp3.controls = true;
        document.getElementById("Audio-mp3").appendChild(audioMp3);
    }

    // not all browsers support ogg, so check if it worked before adding
    if (audioOgg) {
        audioOgg.controls = true;
        document.getElementById("Audio-ogg").appendChild(audioOgg);
    }

    await loadForWebAudio();
};

/**
 * The same sounds, decoded for Web Audio instead (an `AudioBuffer` each).
 */
async function loadForWebAudio() {
    // (it can only play after a click on the page, but it can decode before that)
    const context = new AudioContext();
    const preload = new Preload({
        decodeAudio: (data) => context.decodeAudioData(data),
    });
    const { failedIds } = await preload.loadManifest([
        { id: "mp3", path: "assets/scumm_bar.mp3" },
        { id: "ogg", path: "assets/space_ship_1.ogg" },
    ]);

    if (failedIds.length > 0) {
        console.warn("Failed to decode:", failedIds);
    }

    for (const id of ["mp3", "ogg"]) {
        const buffer = preload.getAudio(id);
        const button = document.getElementById(`WebAudio-${id}`);

        // not all browsers can decode ogg
        if (!buffer) {
            button.textContent = "couldn't decode";
            continue;
        }

        button.disabled = false;
        button.addEventListener("click", async () => {
            await context.resume();

            const source = context.createBufferSource();
            source.buffer = buffer;
            source.connect(context.destination);
            source.start();
        });
    }
}
