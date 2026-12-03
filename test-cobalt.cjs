async function test() {
    try {
        const res = await fetch("https://cobalt.tools/api/instances");
        console.log(await res.text());
    } catch(e) { console.error(e) }
}
test();
