const fs = require('fs');
let code = fs.readFileSync('server.ts', 'utf8');

code = code.replace(/import express from ['"]express['"];/, 'import * as express from "express";');
code = code.replace(/import path from ['"]path['"];/, 'import * as path from "path";');
code = code.replace(/import os from ['"]os['"];/, 'import * as os from "os";');
code = code.replace(/import util from ['"]util['"];/, 'import * as util from "util";');
code = code.replace(/import fs from ['"]fs['"];/, 'import * as fs from "fs";');
code = code.replace(/import crypto from ['"]crypto['"];/, 'import * as crypto from "crypto";');

fs.writeFileSync('server.ts', code);
