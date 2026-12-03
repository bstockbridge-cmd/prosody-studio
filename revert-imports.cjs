const fs = require('fs');
let code = fs.readFileSync('server.ts', 'utf8');

code = code.replace(/import \* as express from "express";/, 'import express from "express";');
code = code.replace(/import \* as path from "path";/, 'import path from "path";');
code = code.replace(/import \* as os from "os";/, 'import os from "os";');
code = code.replace(/import \* as util from "util";/, 'import util from "util";');
code = code.replace(/import \* as fs from "fs";/, 'import fs from "fs";');
code = code.replace(/import \* as crypto from "crypto";/, 'import crypto from "crypto";');

fs.writeFileSync('server.ts', code);
