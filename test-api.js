async function test() {
    try {
        const res = await fetch("https://p.oceansaver.in/ajax/download.php?format=mp3&url=https://www.youtube.com/watch?v=K0pxo-dS9Hc");
        console.log(await res.text());
    } catch(e) { console.error(e) }
}
test();
