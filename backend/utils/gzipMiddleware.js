const zlib = require('zlib');

const COMPRESSIBLE_MIME_RE =
  /^(text\/|application\/(json|javascript|ecmascript|xml|xhtml\+xml)|image\/svg\+xml)/i;

function shouldCompressResponse(req, res) {
  if (!req || !res) return false;
  if (req.method === 'HEAD') return false;
  const acceptEnc = String(req.headers?.['accept-encoding'] || '').toLowerCase();
  if (!acceptEnc.includes('gzip')) return false;
  if (res.statusCode === 204 || res.statusCode === 304) return false;
  if (res.getHeader('Content-Encoding')) return false;

  const cacheCtrl = String(res.getHeader('Cache-Control') || '').toLowerCase();
  if (cacheCtrl.includes('no-transform')) return false;

  const contentType = String(res.getHeader('Content-Type') || '').split(';')[0].trim();
  if (contentType && !COMPRESSIBLE_MIME_RE.test(contentType)) return false;

  const rawLen = Number(res.getHeader('Content-Length'));
  if (Number.isFinite(rawLen) && rawLen > 0 && rawLen < 1024) return false;

  return true;
}

/**
 * Lightweight Node built-in zlib gzip middleware (no external dependency).
 * Saves ~70-85% outbound bandwidth to stay within Azure App Service F1 (165 MB/day).
 */
function createGzipMiddleware(options = {}) {
  const minBytes = Math.max(256, Number(options.minBytes ?? 1024));
  const level = Number(options.level ?? 6);

  return function gzipMiddleware(req, res, next) {
    if (req.method === 'HEAD') return next();
    const acceptEnc = String(req.headers?.['accept-encoding'] || '').toLowerCase();
    if (!acceptEnc.includes('gzip')) return next();

    const existingVary = res.getHeader('Vary');
    if (!existingVary) {
      res.setHeader('Vary', 'Accept-Encoding');
    } else if (!String(existingVary).toLowerCase().includes('accept-encoding')) {
      res.setHeader('Vary', `${existingVary}, Accept-Encoding`);
    }

    const origWrite = res.write.bind(res);
    const origEnd = res.end.bind(res);
    let mode = null; // null | 'passthrough' | 'gzip'
    let gzipStream = null;

    function initMode(firstChunk, encoding) {
      if (mode !== null) return;

      // Single-shot end without prior write()
      const isSingleShotSmall =
        firstChunk !== undefined &&
        Buffer.byteLength(
          Buffer.isBuffer(firstChunk) ? firstChunk : String(firstChunk),
          typeof encoding === 'string' ? encoding : 'utf8'
        ) < minBytes;

      if (isSingleShotSmall || !shouldCompressResponse(req, res)) {
        mode = 'passthrough';
        return;
      }

      mode = 'gzip';
      res.removeHeader('Content-Length');
      res.setHeader('Content-Encoding', 'gzip');

      gzipStream = zlib.createGzip({ level });
      gzipStream.on('data', (compressedChunk) => {
        origWrite(compressedChunk);
      });
      gzipStream.on('end', () => {
        origEnd();
      });
      gzipStream.on('error', () => {
        if (!res.writableEnded) origEnd();
      });
    }

    res.write = function wrappedWrite(chunk, encoding, cb) {
      if (typeof encoding === 'function') {
        cb = encoding;
        encoding = undefined;
      }
      if (mode === null) {
        // Streaming / multi-chunk write: force gzip decision unless uncompressible
        if (!shouldCompressResponse(req, res)) {
          mode = 'passthrough';
        } else {
          mode = 'gzip';
          res.removeHeader('Content-Length');
          res.setHeader('Content-Encoding', 'gzip');
          gzipStream = zlib.createGzip({ level });
          gzipStream.on('data', (c) => origWrite(c));
          gzipStream.on('end', () => origEnd());
          gzipStream.on('error', () => {
            if (!res.writableEnded) origEnd();
          });
        }
      }
      if (mode === 'passthrough' || !gzipStream) {
        return origWrite(chunk, encoding, cb);
      }
      return gzipStream.write(chunk, encoding, cb);
    };

    res.end = function wrappedEnd(chunk, encoding, cb) {
      if (typeof chunk === 'function') {
        cb = chunk;
        chunk = undefined;
        encoding = undefined;
      } else if (typeof encoding === 'function') {
        cb = encoding;
        encoding = undefined;
      }

      if (mode === null) {
        if (!chunk) {
          mode = 'passthrough';
          return origEnd(cb);
        }
        initMode(chunk, encoding);
        if (mode === 'gzip' && gzipStream) {
          const buf = Buffer.isBuffer(chunk) ? chunk : Buffer.from(String(chunk), encoding || 'utf8');
          // Use fast one-shot gzip when single-shot buffer so callback semantics stay exact
          gzipStream.destroy();
          gzipStream = null;
          zlib.gzip(buf, { level }, (err, compressed) => {
            if (err) {
              res.removeHeader('Content-Encoding');
              origWrite(buf);
              origEnd(cb);
              return;
            }
            origWrite(compressed);
            origEnd(cb);
          });
          return true;
        }
        return origEnd(chunk, encoding, cb);
      }

      if (mode === 'passthrough' || !gzipStream) {
        return origEnd(chunk, encoding, cb);
      }

      if (cb) gzipStream.once('end', cb);
      if (chunk !== undefined && chunk !== null) {
        gzipStream.end(chunk, encoding);
      } else {
        gzipStream.end();
      }
      return true;
    };

    next();
  };
}

module.exports = {
  shouldCompressResponse,
  createGzipMiddleware
};
