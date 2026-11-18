import express from 'express';

export function jsonRequest(limit: string): express.RequestHandler {
  const parse = express.json({ limit, inflate: false });
  return (request, response, next) => {
    if (request.is('application/json') === false) {
      next(Object.assign(new Error('Expected application/json'), { type: 'media.unsupported' }));
      return;
    }
    parse(request, response, next);
  };
}
