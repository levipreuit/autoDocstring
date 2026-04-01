export function getFunctionName(functionDefinition: string): string {
    const pattern = /(?:def|class)\s+([\p{L}\p{N}_]+)(?:\[[^\]]*\])?\s*\(/u;

    const match = pattern.exec(functionDefinition);

    if (match == undefined || match[1] == undefined) {
        return "";
    }

    return match[1];
}
