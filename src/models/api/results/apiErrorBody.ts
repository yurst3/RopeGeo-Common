import { requireObject } from '../../auth/fieldValidation';

export type ApiErrorBodyJson = {
    message: string;
    code: string;
};

export class ApiErrorBody {
    constructor(
        public readonly message: string,
        public readonly code: string,
    ) {
        if (typeof message !== 'string' || message.trim() === '') {
            throw new Error('ApiErrorBody.message must be a non-empty string');
        }
        if (typeof code !== 'string' || code.trim() === '') {
            throw new Error('ApiErrorBody.code must be a non-empty string');
        }
    }

    toJSON(): ApiErrorBodyJson {
        return { message: this.message, code: this.code };
    }

    static fromJSON(value: unknown): ApiErrorBody {
        const obj = requireObject(value, 'ApiErrorBody');
        return new ApiErrorBody(obj.message as string, obj.code as string);
    }

    static fromResponseBody(value: unknown): ApiErrorBody {
        return ApiErrorBody.fromJSON(value);
    }

    static tryFromResponseText(text: string): ApiErrorBody | null {
        if (text.trim() === '') return null;
        try {
            return ApiErrorBody.fromJSON(JSON.parse(text) as unknown);
        } catch {
            return null;
        }
    }
}
