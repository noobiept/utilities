import { Preload } from "../build/index.js";

window.onload = async () => {
    const preload = new Preload();

    // the paths are relative to the page
    const { failed_ids } = await preload.loadManifest([
        { id: "json", path: "assets/test.json" },
        { id: "json2", path: "assets/json_without_ext", type: "json" },
        { id: "image", path: "assets/image.png" },
        { id: "text", path: "assets/text.txt" },
        { id: "audio-mp3", path: "assets/scumm_bar.mp3" },
        { id: "audio-ogg", path: "assets/space_ship_1.ogg" },
    ]);

    if (failed_ids.length > 0) {
        console.warn("Failed to load:", failed_ids);
    }

    const json = preload.get("json");
    const json2 = preload.get("json2");
    const image = preload.get("image");
    const text = preload.get("text");
    const audioMp3 = preload.get("audio-mp3");
    const audioOgg = preload.get("audio-ogg");

    document.getElementById("Json").textContent = `${json.ok} / ${json2.nice}`;
    document.getElementById("Image").appendChild(image);
    document.getElementById("Text").textContent = text;

    if (audioMp3) {
        audioMp3.controls = true;
        document.getElementById("Audio-mp3").appendChild(audioMp3);
    }

    // not all browsers support ogg, so check if it worked before adding
    if (audioOgg) {
        audioOgg.controls = true;
        document.getElementById("Audio-ogg").appendChild(audioOgg);
    }
};
