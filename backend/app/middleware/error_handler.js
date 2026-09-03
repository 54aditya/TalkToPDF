import { BaseAppException } from '../core/exceptions.js';
import { logger } from '../core/logging.js';

export function errorHandlerMiddleware(err, req, res, next) {
  if (err instanceof BaseAppException) {
    logger.error(`Application error occurred: ${err.message} - Detail: ${JSON.stringify(err.detail)}`);
    return res.status(err.statusCode).json({
      error: err.name,
      message: err.message,
      detail: err.detail,
    });
  }

  logger.critical(`Unhandled system error: ${err.message}`, err.stack);
  return res.status(500).json({
    error: 'InternalServerError',
    message: 'An unexpected error occurred. Please contact the administrator.',
  });
}
