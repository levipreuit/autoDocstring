import { getFunctionName, tokenizeDefinition } from ".";
import { parseParameters } from "./parse_parameters";
import { splitTypeAndDefault } from "./guess_type";
import { blankLine, indentationOf, preprocessLines, stripMultiLineStrings } from "./utilities";
import { buildLocalClassMap, detectClassType } from "./class_type_detector";
import {
    ClassAttribute,
    DocstringParts,
    MethodEntry,
} from "../docstring_parts";

/** Dunder methods excluded from the public Methods section. */
const DUNDER_METHODS = new Set([
    "__init__", "__repr__", "__str__", "__eq__", "__hash__",
    "__lt__", "__le__", "__gt__", "__ge__", "__ne__",
    "__post_init__", "__new__", "__del__", "__len__", "__iter__",
    "__next__", "__getitem__", "__setitem__", "__delitem__",
    "__contains__", "__enter__", "__exit__", "__call__",
    "__get__", "__set__", "__delete__", "__missing__",
    "__class_getitem__", "__init_subclass__",
]);

/** Pydantic validator decorators whose methods are excluded from the public Methods section. */
const PYDANTIC_VALIDATORS = new Set([
    "validator", "root_validator", "field_validator", "model_validator",
]);

export function parseClass(
    definition: string,
    document: string,
    positionLine: number,
): DocstringParts {
    const rawLines = document.split("\n");
    const classLineIdx = findClassLine(rawLines, positionLine);
    const decorators =
        classLineIdx >= 0 ? collectDecorators(rawLines, classLineIdx) : [];
    const localMap = buildLocalClassMap(rawLines.slice(0, positionLine));
    const classType = detectClassType(definition, decorators, localMap);
    // Scan from positionLine + 1 to avoid the opening `"""` line being
    // treated as a multi-line string opener by stripMultiLineStrings.
    const body = scanClassBody(document, positionLine);

    switch (classType) {
        case "dataclass":
        case "attrs":
        case "pydantic":
            return parseAnnotatedClassBody(definition, body, classType);
        default:
            return parsePlainClassBody(definition, body);
    }
}

function findClassLine(lines: string[], positionLine: number): number {
    const pattern = /\bclass\s+[\p{L}\p{N}_]+/u;
    for (let i = positionLine - 1; i >= 0; i--) {
        if (pattern.test(lines[i])) return i;
    }
    return -1;
}

function collectDecorators(lines: string[], classLineIdx: number): string[] {
    const decorators: string[] = [];
    const pattern = /^\s*@([\p{L}\p{N}_.]+)/u;
    for (let i = classLineIdx - 1; i >= 0; i--) {
        const trimmed = lines[i].trim();
        if (trimmed === "") continue;
        const m = trimmed.match(pattern);
        if (m) {
            decorators.push(m[1].split(".").pop() ?? "");
        } else {
            break;
        }
    }
    return decorators;
}

function scanClassBody(document: string, positionLine: number): string[] {
    const allLines = document.split("\n");

    const quoteLine = allLines[positionLine] ?? "";
    const expectedIndent = indentationOf(quoteLine);

    // Strip multi-line strings only from the body lines that follow the `"""`
    // trigger line.  Processing the full document would cause stripMultiLineStrings
    // to see the `"""` at positionLine as a string opener and blank everything after.
    const bodyLines = stripMultiLineStrings(allLines.slice(positionLine + 1));

    const collected: string[] = [];
    let nestedDepth: number | null = null;

    for (const line of bodyLines) {
        if (blankLine(line)) continue;

        const indent = indentationOf(line);

        // Left the class scope — a non-blank line less indented than the """
        // trigger line means we're back at or above the class definition level.
        if (indent < expectedIndent) break;

        if (nestedDepth !== null) {
            if (indent > nestedDepth) continue; // inside nested scope body
            nestedDepth = null;
        }

        // Track nested def/class: keep the header line, skip its body
        if (/^\s*(?:async\s+)?(?:def|class)\s/.test(line)) {
            nestedDepth = indent;
        }

        collected.push(line);
    }

    return preprocessLines(collected);
}

function parsePlainClassBody(definition: string, body: string[]): DocstringParts {
    const className = getFunctionName(definition);

    const initLine = body.find((l) => /^def\s+__init__\s*\(/.test(l));
    let base: DocstringParts;
    if (initLine) {
        const tokens = tokenizeDefinition(initLine);
        base = parseParameters(tokens, body, className);
    } else {
        base = parseParameters([], body, className);
    }

    const classMethods = parseClassMethods(body);

    return {
        ...base,
        name: className,
        contextType: "class",
        classType: "plain",
        // Class-level annotations (not from __init__) go in Attributes section
        classAttributes: parseClassLevelAnnotations(body),
        classMethods,
        // Exceptions/returns belong to __init__, not the class docstring
        exceptions: [],
        returns: undefined,
        yields: undefined,
    };
}

interface FieldInfo {
    name: string;
    type?: string;
    default?: string;
    isArg: boolean;
}

function parseAnnotatedClassBody(
    definition: string,
    body: string[],
    classType: "dataclass" | "attrs" | "pydantic",
): DocstringParts {
    const className = getFunctionName(definition);
    const fields = extractAnnotatedFields(body, classType);

    const args = fields
        .filter((f) => f.isArg)
        .map((f) => ({ var: f.name, type: f.type ?? "_type_" }));

    const kwargs = fields
        .filter((f) => !f.isArg)
        .map((f) => ({
            var: f.name,
            type: f.type ?? "_type_",
            default: f.default ?? "",
            optional: false,
        }));

    return {
        name: className,
        contextType: "class",
        classType,
        decorators: [],
        args,
        kwargs,
        varArgs: undefined,
        doubleStarKwargs: undefined,
        positionalOnlyArgs: [],
        keywordOnlyArgs: [],
        exceptions: [],
        returns: undefined,
        yields: undefined,
        classAttributes: [],
        classMethods: parseClassMethods(body),
    };
}

function extractAnnotatedFields(
    body: string[],
    classType: "dataclass" | "attrs" | "pydantic",
): FieldInfo[] {
    const fields: FieldInfo[] = [];

    for (const line of body) {
        if (/^(?:async\s+)?def\s+/.test(line)) continue;
        const nameMatch = line.match(/^([\p{L}\p{N}_]+)\s*:/u);
        if (!nameMatch) continue;

        const name = nameMatch[1];

        if (classType === "pydantic" && name.startsWith("_")) continue;
        if (classType === "pydantic" && name === "model_config") continue;

        const rest = line.slice(nameMatch[0].length).trim();
        const [type, defaultValue] = splitTypeAndDefault(rest);

        if (/^ClassVar\b/.test(type)) continue;

        // InitVar[T] for dataclass → required arg, strip the wrapper
        let resolvedType = type || undefined;
        let isArg = defaultValue === undefined;
        let resolvedDefault: string | undefined = defaultValue;

        if (classType === "dataclass") {
            const initVarMatch = type.match(/^InitVar\[(.+)\]$/);
            if (initVarMatch) {
                resolvedType = initVarMatch[1];
                isArg = true;
                resolvedDefault = undefined;
            }
        }

        if (defaultValue !== undefined) {
            const extracted = extractFieldDefault(defaultValue, classType);
            if (extracted === null) {
                // init=False — exclude from docstring entirely
                continue;
            }
            if (classType === "pydantic" && isFieldRequired(defaultValue)) {
                isArg = true;
                resolvedDefault = undefined;
            } else {
                resolvedDefault = extracted;
            }
        }

        fields.push({
            name,
            type: resolvedType,
            default: resolvedDefault,
            isArg,
        });
    }

    return fields;
}

function extractFieldDefault(
    rhs: string,
    classType: string,
): string | null | undefined {
    const trimmed = rhs.trim();

    if (/^(?:(?:attrs|attr)\.)?field\s*\(|^Field\s*\(/.test(trimmed)) {
        if (/\binit\s*=\s*False\b/.test(rhs)) return null;
        if (/\bdefault_factory\b|\bfactory\b/.test(rhs)) return undefined;

        const namedDefault = rhs.match(/\bdefault\s*=\s*([^,)]+)/);
        if (namedDefault) return namedDefault[1].trim();

        if (classType === "pydantic") {
            const firstArg = rhs.match(/Field\s*\(\s*([^,)]+)/);
            if (firstArg) {
                const v = firstArg[1].trim();
                if (v === "..." || v === "PydanticUndefined") return undefined;
                return v;
            }
        }

        return undefined;
    }

    return trimmed || undefined;
}

function isFieldRequired(rhs: string): boolean {
    const t = rhs.trim();
    if (t === "...") return true;
    return /\bField\s*\(\s*\.\.\.\s*[,)]/.test(rhs);
}

function parseClassLevelAnnotations(body: string[]): ClassAttribute[] {
    const attrs: ClassAttribute[] = [];

    for (const line of body) {
        if (/^(?:async\s+)?def\s+/.test(line)) continue;
        const nameMatch = line.match(/^([\p{L}\p{N}_]+)\s*:/u);
        if (!nameMatch) continue;

        const name = nameMatch[1];
        const rest = line.slice(nameMatch[0].length).trim();
        const [type, defaultVal] = splitTypeAndDefault(rest);

        if (/^ClassVar\b/.test(type)) continue;

        attrs.push({ var: name, type: type || undefined, default: defaultVal });
    }

    return attrs;
}

function parseClassMethods(body: string[]): MethodEntry[] {
    const methods: MethodEntry[] = [];
    const defPattern = /^(?:async\s+)?def\s+([\p{L}\p{N}_]+)/u;
    const decoratorPattern = /^@([\p{L}\p{N}_.]+)/u;
    let pendingDecorators: string[] = [];

    for (const line of body) {
        const decMatch = line.match(decoratorPattern);
        if (decMatch) {
            pendingDecorators.push(decMatch[1].split(".").pop() ?? "");
            continue;
        }

        const defMatch = line.match(defPattern);
        if (defMatch) {
            const methodName = defMatch[1];
            if (!DUNDER_METHODS.has(methodName)) {
                const isValidator = pendingDecorators.some((d) =>
                    PYDANTIC_VALIDATORS.has(d),
                );
                if (!isValidator) {
                    methods.push({ name: methodName });
                }
            }
            pendingDecorators = [];
        } else {
            pendingDecorators = [];
        }
    }

    return methods;
}
