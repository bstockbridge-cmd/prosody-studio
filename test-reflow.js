function reflowPrompter(parsedChunks) {
    const allWords = [];
    parsedChunks.forEach(chunk => {
        if (chunk.type === 'text' && chunk.words) {
            allWords.push(...chunk.words);
        }
    });
    
    const newChunks = [];
    let currentParagraph = [];
    
    for (let i = 0; i < allWords.length; i++) {
        const w = allWords[i];
        currentParagraph.push(w);
        
        // natural paragraph break if it ends in punctuation and it's long enough
        // or if it's really long
        const isSentenceEnd = /[.?!]["']?$/.test(w.text);
        if ((isSentenceEnd && currentParagraph.length > 25) || currentParagraph.length > 60) {
            newChunks.push({ type: 'text', words: currentParagraph });
            newChunks.push({ type: 'empty_line' });
            currentParagraph = [];
        }
    }
    
    if (currentParagraph.length > 0) {
        newChunks.push({ type: 'text', words: currentParagraph });
    }
    
    return newChunks;
}

const mockChunks = [
    { type: 'text', words: [{text: "Hello"}, {text: "world."}] },
    { type: 'empty_line' },
    { type: 'text', words: [{text: "This"}, {text: "is"}, {text: "a"}, {text: "test."}] }
];

console.log(reflowPrompter(mockChunks));
