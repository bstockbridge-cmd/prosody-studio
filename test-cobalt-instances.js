async function getInstances() {
    try {
        const res = await fetch("https://cobalt-api.kwiatekm.com/instances");
        const html = await res.text();
        console.log(html.slice(0, 500));
    } catch(e) { console.error(e) }
}
getInstances();
