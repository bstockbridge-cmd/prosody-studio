import { Innertube } from 'youtubei.js';
async function test() {
    try {
        const yt = await Innertube.create({ generate_session_locally: true });
        console.log("visitorData:", yt.session.context.client.visitorData);
        console.log("poToken:", yt.session.po_token);
    } catch(e) { console.error(e) }
}
test();
