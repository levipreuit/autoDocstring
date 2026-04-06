import { ClassType } from "../docstring_parts";
import { preprocessLines } from "./utilities";

const KNOWN_BASES = new Set([
    "BaseModel",
    "BaseSettings",
    "SQLModel",
    "Struct", // msgspec
]);

/**
 * Build a map of class name → direct base class names from the lines above the
 * cursor. Only classes defined in the same file are resolved; cross-file
 * inheritance remains an unresolved gap.
 *
 * Generic type parameters (e.g. `Generic[T]`) are stripped so that `Generic`
 * does not pollute the base-name lookup.
 */
export function buildLocalClassMap(lines: string[]): Map<string, string[]> {
    const map = new Map<string, string[]>();
    const processed = preprocessLines(lines);
    const pattern = /^class\s+([\p{L}\p{N}_]+)\s*(?:\(([^)]*)\))?/u;
    for (const line of processed) {
        const m = line.match(pattern);
        if (!m) continue;
        const bases = m[2]
            ? m[2]
                  .split(",")
                  .map((b) => b.trim().replace(/\[.*$/, "").split(".").pop() ?? "")
                  .filter((b) => b.length > 0)
            : [];
        map.set(m[1], bases);
    }
    return map;
}

/**
 * Returns true if `name` is (transitively, within the same file) a subclass of
 * one of the well-known dataclass-like base classes.
 */
export function isKnownDataclassBase(
    name: string,
    localMap: Map<string, string[]>,
    seen = new Set<string>(),
): boolean {
    if (KNOWN_BASES.has(name)) return true;
    if (seen.has(name)) return false;
    seen.add(name);
    return (localMap.get(name) ?? []).some((b) =>
        isKnownDataclassBase(b, localMap, seen),
    );
}

/**
 * Extract the direct base class names from a class definition string such as
 * `class Foo(Base1, Base2):`.  Generic parameters are stripped.
 */
export function extractBaseNames(definition: string): string[] {
    const m = definition.match(/class\s+[\p{L}\p{N}_]+\s*\(([^)]*)\)/u);
    if (!m || !m[1]) return [];
    return m[1]
        .split(",")
        .map((b) => b.trim().replace(/\[.*$/, "").split(".").pop() ?? "")
        .filter((b) => b.length > 0);
}

/**
 * Determine the class type based on decorators and base classes.
 * Priority: dataclass > attrs > pydantic/sqlmodel/msgspec > plain
 */
export function detectClassType(
    definition: string,
    decorators: string[],
    localMap: Map<string, string[]>,
): ClassType {
    // Priority 1: @dataclass / @dataclasses.dataclass
    if (decorators.some((d) => /^(?:dataclasses\.)?dataclass$/.test(d))) {
        return "dataclass";
    }
    // Priority 2: attrs decorators
    if (
        decorators.some((d) =>
            /^(?:attrs?\.)?(?:s|attrs|define|mutable|frozen)$/.test(d),
        )
    ) {
        return "attrs";
    }
    // Priority 3: pydantic / SQLModel / msgspec via base class (with transitive resolution)
    const baseNames = extractBaseNames(definition);
    if (baseNames.some((b) => isKnownDataclassBase(b, localMap))) {
        return "pydantic";
    }
    return "plain";
}
