import { ArgumentsHost, Catch, HttpException, Logger, ServiceUnavailableException } from '@nestjs/common';
import { BaseExceptionFilter } from '@nestjs/core';
import { STATUS_CODES } from 'node:http';

export class DatabaseUnavailableException extends ServiceUnavailableException {
  constructor() {
    super({ status: 'degraded', scope: 'database', database: 'down' });
  }
}

@Catch()
export class SafeExceptionsFilter extends BaseExceptionFilter {
  private readonly logger = new Logger(SafeExceptionsFilter.name);

  catch(exception: unknown, host: ArgumentsHost) {
    if (exception instanceof DatabaseUnavailableException) return super.catch(exception, host);

    if (exception instanceof HttpException) {
      const status = exception.getStatus();
      if (status === 400 || status === 404 || status === 503) {
        return super.catch(new HttpException(STATUS_CODES[status]!, status), host);
      }
      if (status >= 400 && status < 500) return super.catch(exception, host);
    }

    if (exception && typeof exception === 'object' && 'statusCode' in exception) {
      const status = exception.statusCode;
      if (typeof status === 'number' && Number.isInteger(status) && status >= 400 && status < 500) {
        return super.catch(new HttpException(STATUS_CODES[status] ?? 'Request failed', status), host);
      }
    }

    this.logger.error('Unexpected API error');
    return super.catch(new HttpException('Internal Server Error', 500), host);
  }
}
