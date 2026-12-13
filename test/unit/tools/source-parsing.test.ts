// Packages
import {
  describe,
  expect,
  it,
} from 'vitest';

// Local Imports
import { MoneyPuckApi } from '../../../src/nhl/money-puck-api';
import { HtmlText } from '../../../src/tools/format/html-text';

describe(
  'HtmlText',
  (): void => {
    it(
      'turns list items into plain text with hyphens for dashes',
      (): void => {
        expect(HtmlText.items('<ul class="striped-list">\r\n\t<li>Jim Hiller: Sept. 29, 2026 &ndash; Present</li>\r\n\t<li><em>(No Captain)</em>: Oct. 9, 2024&nbsp;&ndash; April 15, 2026</li>\r\n\t<li>Ren&eacute; Lemieux &#8212; 1990</li>\r\n</ul>')).toEqual([
          'Jim Hiller: Sept. 29, 2026 - Present',
          '(No Captain) : Oct. 9, 2024 - April 15, 2026',
          'René Lemieux - 1990',
        ]);
      },
    );

    it(
      'handles missing and list-free text',
      (): void => {
        expect(HtmlText.items(null)).toEqual([]);
        expect(HtmlText.items('First<br>Second')).toEqual([
          'First',
          'Second',
        ]);
      },
    );
  },
);

describe(
  'MoneyPuckApi.parse',
  (): void => {
    it(
      'reads numbers, quoted fields and keeps the first of repeated columns',
      (): void => {
        expect(MoneyPuckApi.parse('team,season,name,team,xGoals\r\nTOR,2026,"Doe, ""Jo""",TOR2,1.5\n')).toEqual([
          {
            team: 'TOR',
            season: 2026,
            name: 'Doe, "Jo"',
            xGoals: 1.5,
          },
        ]);
      },
    );

    it(
      'keeps long line IDs exact and maps old team codes',
      (): void => {
        expect(MoneyPuckApi.parse('lineId,team,games_played\n847899184772098479314,T.B,82\n')).toEqual([
          {
            lineId: '847899184772098479314',
            team: 'TBL',
            games_played: 82,
          },
        ]);
      },
    );
  },
);
