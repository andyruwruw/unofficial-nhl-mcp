// Local Imports
import packageJson from '../package.json';

/**
 * Package name and version, read from package.json at build time.
 */
export class Version {
  /**
   * The npm package name.
   */
  static readonly NAME: string = packageJson.name;

  /**
   * The package version.
   */
  static readonly VERSION: string = packageJson.version;

  /**
   * Source repository, linked from the User-Agent.
   */
  static readonly REPOSITORY = 'https://github.com/andyruwruw/unofficial-nhl-mcp';

  /**
   * User-Agent sent to the NHL so they can identify and contact us.
   */
  static readonly USER_AGENT = `${Version.NAME}/${Version.VERSION} (+${Version.REPOSITORY})`;
}
