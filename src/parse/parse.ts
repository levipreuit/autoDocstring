import { getBody, getDefinition, getFunctionName, parseParameters, tokenizeDefinition } from ".";
import { DocstringParts, ContextType } from "../docstring_parts";
import { parseClass } from "./parse_class";
import { parseModule } from "./parse_module";

export function parse(document: string, positionLine: number): DocstringParts {
    const definition = getDefinition(document, positionLine);
    const ctx = detectContext(definition, document, positionLine);

    if (ctx === "module") {
        return parseModule(document);
    }

    if (ctx === "class") {
        return parseClass(definition, document, positionLine);
    }

    // Function context: existing pipeline unchanged
    const body = getBody(document, positionLine);
    const parameterTokens = tokenizeDefinition(definition);
    const functionName = getFunctionName(definition);
    return parseParameters(parameterTokens, body, functionName);
}

function detectContext(
    definition: string,
    document: string,
    positionLine: number,
): ContextType {
    if (definition.trimStart().startsWith("class ")) return "class";

    if (definition === "") {
        // No def/class found above cursor.  Check if we are before the first
        // top-level def/class in the file → module preamble.
        const lines = document.split("\n");
        const firstDefOrClass = lines.findIndex((l) =>
            /^(?:async\s+)?def\s|^class\s/.test(l),
        );
        if (firstDefOrClass === -1 || positionLine <= firstDefOrClass) {
            return "module";
        }
    }

    return "function";
}
