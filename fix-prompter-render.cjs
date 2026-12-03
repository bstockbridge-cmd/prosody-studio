const fs = require('fs');
let code = fs.readFileSync('src/App.tsx', 'utf8');

const oldRender = `            <div className="max-w-4xl mx-auto font-serif text-gray-800 dark:text-gray-200 break-words transition-colors duration-300" style={{ fontSize: '2.5rem', lineHeight: '1.7', wordBreak: 'break-word', overflowWrap: 'anywhere' }}>
              {(prompterChunks || parsedChunks).map((chunk, chunkIndex) => {
                if (chunk.type === 'label') {
                  return (
                    <div key={\`label-\${chunkIndex}\`} className="font-sans font-black text-gray-400 dark:text-gray-600 mt-16 mb-6 block tracking-tight uppercase transition-colors" style={{ fontSize: '1.8rem' }}>
                      {chunk.text}
                    </div>
                  );
                } else if (chunk.type === 'empty_line') {
                  return <div key={\`empty-\${chunkIndex}\`} className="h-12 block"></div>;
                } else {
                  return (
                    <div key={\`text-\${chunkIndex}\`} className="mb-14 block">
                      {chunk.words.map((wordObj) => (
                        <React.Fragment key={wordObj.index}>
                          <span style={getWordStyle(wordObj.index)}>
                            {wordObj.text}
                            {wordIntonations[wordObj.index] === 2 && <span className="text-[0.6em] ml-0.5 inline-block align-baseline">↗</span>}
                            {wordIntonations[wordObj.index] === 3 && <span className="text-[0.6em] ml-0.5 inline-block align-baseline">↘</span>}
                          </span>
                          {wordObj.index < totalWords - 1 && !wordObj.isLastInChunk && (
                            <span className="inline-block align-middle">
                              {renderSpace(wordObj.index)}
                            </span>
                          )}
                        </React.Fragment>
                      ))}
                    </div>
                  );
                }
              })}
            </div>`;

const newRender = `            <div 
              className="max-w-4xl mx-auto font-serif text-gray-800 dark:text-gray-200 break-words transition-colors duration-300 focus:outline-none" 
              style={{ fontSize: '2.5rem', lineHeight: '1.7', wordBreak: 'break-word', overflowWrap: 'anywhere' }}
              contentEditable={true}
              suppressContentEditableWarning={true}
              onBlur={handlePrompterBlur}
            >
              {(prompterChunks || parsedChunks).map((chunk, chunkIndex) => {
                if (chunk.type === 'label') {
                  return (
                    <div key={\`label-\${chunkIndex}\`} className="font-sans font-black text-gray-400 dark:text-gray-600 mt-16 mb-6 block tracking-tight uppercase transition-colors" style={{ fontSize: '1.8rem' }} data-ignore={true}>
                      {chunk.text}
                    </div>
                  );
                } else if (chunk.type === 'empty_line') {
                  return <div key={\`empty-\${chunkIndex}\`} className="h-12 block"></div>;
                } else {
                  return (
                    <div key={\`text-\${chunkIndex}\`} className="mb-14 block">
                      {chunk.words.map((wordObj) => (
                        <React.Fragment key={wordObj.index}>
                          <span style={getWordStyle(wordObj.index)} data-word-index={wordObj.index}>
                            {wordObj.text}
                            {wordIntonations[wordObj.index] === 2 && <span className="text-[0.6em] ml-0.5 inline-block align-baseline" data-ignore={true}>↗</span>}
                            {wordIntonations[wordObj.index] === 3 && <span className="text-[0.6em] ml-0.5 inline-block align-baseline" data-ignore={true}>↘</span>}
                          </span>
                          {wordObj.index < totalWords - 1 && !wordObj.isLastInChunk && (
                            <span className="inline-block align-middle" data-space-span={true}>
                              {renderSpace(wordObj.index)}
                            </span>
                          )}
                        </React.Fragment>
                      ))}
                    </div>
                  );
                }
              })}
            </div>`;

code = code.replace(oldRender, newRender);
fs.writeFileSync('src/App.tsx', code);
