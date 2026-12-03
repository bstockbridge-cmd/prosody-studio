import re

with open('src/App.tsx', 'r') as f:
    content = f.read()

# Replace YT video sync back
yt_new = """                                  const diff = t - e.target.currentTime;
                                  if (Math.abs(diff) > 1.5) {
                                      ytPlayerRef.current.seekTo(e.target.currentTime);
                                  } else if (Math.abs(diff) > 0.25) {
                                      e.target.currentTime = t;
                                  }"""
yt_old = """                                  const diff = t - e.target.currentTime;
                                  if (Math.abs(diff) > 0.5) {
                                      ytPlayerRef.current.seekTo(e.target.currentTime);
                                  }"""
content = content.replace(yt_old, yt_new)

# Replace TED video sync back
ted_new = """                              const diff = tedVideoRef.current.currentTime - e.target.currentTime;
                              if (Math.abs(diff) > 1.5) {
                                 tedVideoRef.current.currentTime = e.target.currentTime;
                              } else if (Math.abs(diff) > 0.25) {
                                 e.target.currentTime = tedVideoRef.current.currentTime;
                              }"""
ted_old = """                              const diff = tedVideoRef.current.currentTime - e.target.currentTime;
                              if (Math.abs(diff) > 0.5) {
                                 tedVideoRef.current.currentTime = e.target.currentTime;
                              }"""
content = content.replace(ted_old, ted_new)

with open('src/App.tsx', 'w') as f:
    f.write(content)
print("Restored audio sync loops.")
