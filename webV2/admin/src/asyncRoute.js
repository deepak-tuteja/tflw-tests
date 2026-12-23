// Forwards a rejected async handler to the error middleware, so apiClient.js's ApiError reaches
// server.js's single error handler. Express 5 also does this on its own; Express 4 did not.
export function asyncRoute(handler) {
  return (req, res, next) => {
    handler(req, res, next).catch(next);
  };
}
