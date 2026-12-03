with open('server.ts', 'r') as f:
    content = f.read()

content = content.replace("TextToIpa.loadDict();", "try { TextToIpa.loadDict(); } catch (e) { console.error('Failed to load dict:', e); }")

with open('server.ts', 'w') as f:
    f.write(content)
