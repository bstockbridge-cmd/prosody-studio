const instances = [
    "https://pipedapi.tokhmi.xyz",
    "https://pipedapi.syncpundit.io",
    "https://api.piped.projectsegfau.lt",
    "https://pipedapi.smnz.de",
    "https://piped-api.garudalinux.org"
];

async function test() {
    for (const inst of instances) {
        try {
            console.log("Trying", inst);
            const res = await fetch(`${inst}/streams/K0pxo-dS9Hc`, { timeout: 3000 });
            if (res.ok) {
                const data = await res.json();
                console.log(inst, "SUCCESS", data.audioStreams[0].url);
                return;
            } else {
                console.log(inst, "Status", res.status);
            }
        } catch(e) {
            console.log(inst, "Error", e.message);
        }
    }
}
test();
