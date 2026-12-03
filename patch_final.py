import re

with open('src/App.tsx', 'r') as f:
    content = f.read()

# Fix the YouTube player seeking loop and remove `e.target.currentTime = t` which causes audio stuttering
yt_old = """                                  const diff = t - e.target.currentTime;
                                  if (Math.abs(diff) > 1.5) {
                                      ytPlayerRef.current.seekTo(e.target.currentTime);
                                  } else if (Math.abs(diff) > 0.25) {
                                      e.target.currentTime = t;
                                  }"""
yt_new = """                                  const diff = t - e.target.currentTime;
                                  if (Math.abs(diff) > 0.5) {
                                      ytPlayerRef.current.seekTo(e.target.currentTime);
                                  }"""
content = content.replace(yt_old, yt_new)

ted_old = """                              const diff = tedVideoRef.current.currentTime - e.target.currentTime;
                              if (Math.abs(diff) > 1.5) {
                                 tedVideoRef.current.currentTime = e.target.currentTime;
                              } else if (Math.abs(diff) > 0.25) {
                                 e.target.currentTime = tedVideoRef.current.currentTime;
                              }"""
ted_new = """                              const diff = tedVideoRef.current.currentTime - e.target.currentTime;
                              if (Math.abs(diff) > 0.5) {
                                 tedVideoRef.current.currentTime = e.target.currentTime;
                              }"""
content = content.replace(ted_old, ted_new)

# Fix the useEffect that might throw "Script error." due to ytPlayerRef.current.mute() not being a function
effect_old = """  useEffect(() => {
     if (activeTedTalk?.videoId?.length === 11 && activeTedTalk?.audioUrl && ytPlayerRef.current) {
        ytPlayerRef.current.mute();
     }
  }, [activeTedTalk]);"""

effect_new = """  useEffect(() => {
     try {
         if (activeTedTalk?.videoId?.length === 11 && activeTedTalk?.audioUrl && ytPlayerRef.current && typeof ytPlayerRef.current.mute === 'function') {
            ytPlayerRef.current.mute();
         }
     } catch(e) {
         console.warn("Failed to mute player", e);
     }
  }, [activeTedTalk]);"""
content = content.replace(effect_old, effect_new)

# Just in case, add an error catch to playerRef.current.getCurrentTime()
get_time_old = """Promise.resolve(playerRef.current.getCurrentTime()).then(time => { setVideoCurrentTime(time || 0); }).catch(e => console.error("time error", e));"""
get_time_new = """try { Promise.resolve(playerRef.current.getCurrentTime()).then(time => { setVideoCurrentTime(time || 0); }).catch(e => console.error("time error", e)); } catch(e) {}"""
content = content.replace(get_time_old, get_time_new)

with open('src/App.tsx', 'w') as f:
    f.write(content)
print("Patched App.tsx with fixes.")
