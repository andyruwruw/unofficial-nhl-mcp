/**
 * Comparison operators the stats API accepts in `cayenneExp`.
 */
export type CayenneOperator = '=' | '!=' | '>' | '>=' | '<' | '<=' | 'in' | 'like';

/**
 * A scalar value in a condition.
 */
export type CayenneValue = string | number;

/**
 * One condition in a cayenne expression, e.g. `positionCode = "D"`.
 */
export interface CayenneCondition {
  /**
   * Stats field name, such as `seasonId` or `positionCode`.
   */
  property: string;

  /**
   * Comparison operator.
   */
  operator: CayenneOperator;

  /**
   * Value to compare against; an array for `in`.
   */
  value: CayenneValue | CayenneValue[];
}

/**
 * One sort key.
 */
export interface CayenneSort {
  /**
   * Stats field name to sort by.
   */
  property: string;

  /**
   * Sort direction.
   */
  direction: 'ASC' | 'DESC';
}

/**
 * A complete stats REST query.
 */
export interface StatsQuery {
  /**
   * Conditions on the row itself, joined with `and` into `cayenneExp`.
   */
  conditions: CayenneCondition[];

  /**
   * Conditions on aggregated totals, joined into `factCayenneExp`. Used for minimums such as games played.
   */
  factConditions?: CayenneCondition[];

  /**
   * Sort keys, most significant first.
   */
  sort: CayenneSort[];

  /**
   * Maximum rows to return.
   */
  limit: number;

  /**
   * Rows to skip, for paging.
   */
  start?: number;
}

/**
 * Builds stats REST query strings so callers never write `cayenneExp` by hand.
 */
export class CayenneQueryBuilder {
  /**
   * Property names must be plain identifiers so they can't inject syntax.
   */
  private static readonly PROPERTY = /^[A-Za-z][A-Za-z0-9]*$/;

  /**
   * Builds the URL query parameters for a stats report.
   *
   * @param {StatsQuery} query Conditions, sort and paging.
   * @returns {URLSearchParams} Parameters ready to append to a report URL.
   */
  static params(query: StatsQuery): URLSearchParams {
    const params = new URLSearchParams({
      cayenneExp: CayenneQueryBuilder.expression(query.conditions),
      sort: JSON.stringify(query.sort.map((sort: CayenneSort): CayenneSort => ({
        property: CayenneQueryBuilder.property(sort.property),
        direction: sort.direction,
      }))),
      limit: String(query.limit),
      start: String(query.start ?? 0),
    });

    if (query.factConditions?.length) {
      params.set(
        'factCayenneExp',
        CayenneQueryBuilder.expression(query.factConditions),
      );
    }

    return params;
  }

  /**
   * Joins conditions with `and`.
   *
   * @param {CayenneCondition[]} conditions Conditions to join.
   * @returns {string} The cayenne expression.
   */
  static expression(conditions: CayenneCondition[]): string {
    return conditions.map((condition: CayenneCondition): string => (CayenneQueryBuilder.condition(condition))).join(' and ');
  }

  /**
   * Renders one condition.
   *
   * @param {CayenneCondition} condition Condition to render.
   * @returns {string} The condition as cayenne syntax.
   */
  static condition(condition: CayenneCondition): string {
    const property = CayenneQueryBuilder.property(condition.property);

    if (condition.operator === 'in') {
      const values = Array.isArray(condition.value) ? condition.value : [
        condition.value,
      ];

      return `${property} in (${values.map((value: CayenneValue): string => (CayenneQueryBuilder.value(value))).join(',')})`;
    }

    if (Array.isArray(condition.value)) {
      throw new Error(`Operator ${condition.operator} takes a single value`);
    }

    if (condition.operator === 'like') {
      return `${property} likeIgnoreCase ${CayenneQueryBuilder.value(condition.value)}`;
    }

    return `${property}${condition.operator}${CayenneQueryBuilder.value(condition.value)}`;
  }

  /**
   * Validates a property name.
   *
   * @param {string} property Candidate property name.
   * @returns {string} The same name when valid.
   */
  private static property(property: string): string {
    if (!CayenneQueryBuilder.PROPERTY.test(property)) {
      throw new Error(`Invalid stats property name: ${property}`);
    }

    return property;
  }

  /**
   * Renders a value: numbers as is, strings double-quoted with quotes and backslashes removed.
   *
   * @param {CayenneValue} value Value to render.
   * @returns {string} The rendered value.
   */
  private static value(value: CayenneValue): string {
    if (typeof value === 'number') {
      if (!Number.isFinite(value)) {
        throw new Error(`Invalid stats value: ${value}`);
      }

      return String(value);
    }

    return `"${value.replace(
      /["\\]/g,
      '',
    )}"`;
  }
}
