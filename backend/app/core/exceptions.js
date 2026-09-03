export class BaseAppException extends Error {
  constructor(message, statusCode = 500, detail = null) {
    super(message);
    this.name = this.constructor.name;
    this.statusCode = statusCode;
    this.detail = detail;
  }
}

export class NotFoundException extends BaseAppException {
  constructor(message, detail = null) {
    super(message, 404, detail);
  }
}

export class UnauthorizedException extends BaseAppException {
  constructor(message = 'Unauthorized access', detail = null) {
    super(message, 401, detail);
  }
}

export class ForbiddenException extends BaseAppException {
  constructor(message = 'Action forbidden', detail = null) {
    super(message, 403, detail);
  }
}

export class ValidationException extends BaseAppException {
  constructor(message, detail = null) {
    super(message, 400, detail);
  }
}

export class DatabaseException extends BaseAppException {
  constructor(message, detail = null) {
    super(message, 500, detail);
  }
}

export class ExternalAPIException extends BaseAppException {
  constructor(message, detail = null) {
    super(message, 502, detail);
  }
}
