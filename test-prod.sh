sed -i 's/const PORT = 3000;/const PORT = process.env.PORT || 3000;/g' server.ts
npm run build
PORT=3001 NODE_ENV=production node dist/server.cjs &
sleep 2
curl http://localhost:3001/api/health
kill %1
sed -i 's/const PORT = process.env.PORT || 3000;/const PORT = 3000;/g' server.ts
npm run build
