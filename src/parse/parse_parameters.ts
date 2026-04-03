import { guessType } from ".";
import { hasTypeHint } from "./guess_type";
import {
    Argument,
    Decorator,
    DocstringParts,
    Exception,
    KeywordArgument,
    Returns,
    Yields,
} from "../docstring_parts";

export function parseParameters(
    parameterTokens: string[],
    body: string[],
    functionName: string,
): DocstringParts {
    return {
        name: functionName,
        decorators: parseDecorators(parameterTokens),
        args: parseArguments(parameterTokens),
        kwargs: parseKeywordArguments(parameterTokens),
        varArgs: parseVarArgs(parameterTokens),
        doubleStarKwargs: parseDoubleStarKwargs(parameterTokens),
        positionalOnlyArgs: parsePositionalOnlyArgs(parameterTokens),
        keywordOnlyArgs: parseKeywordOnlyArgs(parameterTokens),
        returns: parseReturn(parameterTokens, body),
        yields: parseYields(parameterTokens, body),
        exceptions: parseExceptions(body),
    };
}

function parseDecorators(parameters: string[]): Decorator[] {
    const decorators: Decorator[] = [];
    const pattern = /^@([\p{L}\p{N}_]+)/u;

    for (const param of parameters) {
        const match = param.trim().match(pattern);

        if (match == null) {
            continue;
        }

        decorators.push({
            name: match[1],
        });
    }

    return decorators;
}

function parseArguments(parameters: string[]): Argument[] {
    const args: Argument[] = [];
    const excludedArgs = ["self", "cls"];
    const pattern = /^([\p{L}\p{N}_]+)/u;

    for (const param of parameters) {
        const match = param.trim().match(pattern);

        if (match == null || param.includes("=") || inArray(param, excludedArgs)) {
            continue;
        }

        args.push({
            var: match[1],
            type: guessType(param),
        });
    }

    return args;
}

function parseKeywordArguments(parameters: string[]): KeywordArgument[] {
    const kwargs: KeywordArgument[] = [];
    const pattern = /^([\p{L}\p{N}_]+)(?:\s*:[^=]+)?\s*=\s*(.+)/u;

    for (const param of parameters) {
        const match = param.trim().match(pattern);

        if (match == null) {
            continue;
        }

        kwargs.push({
            var: match[1],
            default: match[2],
            type: guessType(param),
            optional: !hasTypeHint(param.trim()),
        });
    }

    return kwargs;
}

function parseVarArgs(parameters: string[]): Argument | undefined {
    const pattern = /^\*([\p{L}\p{N}_]+)/u;

    for (const param of parameters) {
        const trimmed = param.trim();
        if (!trimmed.startsWith("*") || trimmed.startsWith("**")) {
            continue;
        }
        const match = trimmed.match(pattern);
        if (match == null) {
            continue;
        }
        return { var: match[1], type: guessType(trimmed.slice(1)) };
    }
    return undefined;
}

function parseDoubleStarKwargs(parameters: string[]): Argument | undefined {
    const pattern = /^\*\*([\p{L}\p{N}_]+)/u;

    for (const param of parameters) {
        const trimmed = param.trim();
        if (!trimmed.startsWith("**")) {
            continue;
        }
        const match = trimmed.match(pattern);
        if (match == null) {
            continue;
        }
        return { var: match[1], type: guessType(trimmed.slice(2)) };
    }
    return undefined;
}

function parsePositionalOnlyArgs(parameters: string[]): Argument[] {
    const excludedArgs = ["self", "cls"];
    const pattern = /^([\p{L}\p{N}_]+)/u;
    const slashIdx = parameters.findIndex((p) => p.trim() === "/");
    if (slashIdx === -1) {
        return [];
    }

    const args: Argument[] = [];
    for (let i = 0; i < slashIdx; i++) {
        const param = parameters[i].trim();
        const match = param.match(pattern);
        if (match == null || param.includes("=") || inArray(param, excludedArgs)) {
            continue;
        }
        args.push({ var: match[1], type: guessType(param) });
    }
    return args;
}

function parseKeywordOnlyArgs(parameters: string[]): Argument[] {
    const pattern = /^([\p{L}\p{N}_]+)/u;
    const starIdx = parameters.findIndex((p) => p.trim() === "*");
    if (starIdx === -1) {
        return [];
    }

    const args: Argument[] = [];
    for (let i = starIdx + 1; i < parameters.length; i++) {
        const param = parameters[i].trim();
        if (param.startsWith("*") || param.startsWith("->")) {
            continue;
        }
        const match = param.match(pattern);
        if (match == null || param.includes("=")) {
            continue;
        }
        args.push({ var: match[1], type: guessType(param) });
    }
    return args;
}

function parseReturn(parameters: string[], body: string[]): Returns {
    const returnType = parseReturnFromDefinition(parameters);

    if (returnType == null || isIterator(returnType.type)) {
        return parseFromBody(body, /\breturn /);
    }

    return returnType;
}

function parseYields(parameters: string[], body: string[]): Yields {
    const returnType = parseReturnFromDefinition(parameters);

    if (returnType != null && isIterator(returnType.type)) {
        return returnType as Yields;
    }

    // To account for functions that yield but don't have a yield signature
    const yieldType = returnType ? returnType.type : undefined;
    const yieldInBody = parseFromBody(body, /\byield /);

    if (yieldInBody != null && yieldType != undefined) {
        yieldInBody.type = `Iterator[${yieldType}]`;
    }

    return yieldInBody;
}

function parseReturnFromDefinition(parameters: string[]): Returns | null {
    const pattern = /^->\s*(["']?)(.*)\1\s*$/;

    for (const param of parameters) {
        const match = param.trim().match(pattern);

        if (match == null) {
            continue;
        }

        const NO_RETURN_TYPES = new Set(["None", "NoReturn", "Never"]);
        return NO_RETURN_TYPES.has(match[2]) ? null : { type: match[2] };
    }

    return null;
}

function parseExceptions(body: string[]): Exception[] {
    const exceptions: Exception[] = [];
    const pattern = /(?<!#.*)raise\s+([\w.]+)/;

    for (const line of body) {
        const match = line.match(pattern);

        if (match == null) {
            continue;
        }

        exceptions.push({ type: match[1] });
    }

    return exceptions.filter((e, i, arr) => arr.findIndex((x) => x.type === e.type) === i);
}

export function inArray<type>(item: type, array: type[]) {
    return array.some((x) => item === x);
}

function parseFromBody(body: string[], pattern: RegExp): Returns | Yields {
    for (const line of body) {
        const match = line.match(pattern);

        if (match == null) {
            continue;
        }

        return { type: undefined };
    }

    return undefined;
}

function isIterator(type: string): boolean {
    return (
        type.startsWith("Generator") ||
        type.startsWith("Iterator") ||
        type.startsWith("AsyncGenerator") ||
        type.startsWith("AsyncIterator")
    );
}
