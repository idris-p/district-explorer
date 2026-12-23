import RedbridgeStreetSign from './RedbridgeStreetSign';
import HaveringStreetSign from './HaveringStreetSign';
import EnfieldStreetSign from './EnfieldStreetSign';
import HarrowStreetSign from './HarrowStreetSign';
import BarnetStreetSign from './BarnetStreetSign';
import HaringeyStreetSign from './HaringeyStreetSign';
import BarkingDagenhamStreetSign from './BarkingDagenhamStreetSign';
import MertonStreetSign from './MertonStreetSign';
import CroydonStreetSign from './CroydonStreetSign';
import WandsworthStreetSign from './WandsworthStreetSign';
import NewhamStreetSign from './NewhamStreetSign';
import TowerHamletsStreetSign from './TowerHamletsStreetSign';
import HackneyStreetSign from './HackneyStreetSign';
import WestminsterStreetSign from './WestminsterStreetSign';
import CityStreetSign from './CityStreetSign';
import LambethStreetSign from './LambethStreetSign';
import SouthwarkStreetSign from './SouthwarkStreetSign';
import BromleyStreetSign from './BromleyStreetSign';
import EalingStreetSign from './EalingStreetSign';
import BexleyStreetSign from './BexleyStreetSign';
import KingstonStreetSign from './KingstonStreetSign';
import RichmondStreetSign from './RichmondStreetSign';
import HounslowStreetSign from './HounslowStreetSign';
import HillingdonStreetSign from './HillingdonStreetSign';
import LewishamStreetSign from './LewishamStreetSign';
import HammersmithFulhamStreetSign from './HammersmithFulhamStreetSign';
import KensingtonChelseaStreetSign from './KensingtonChelseaStreetSign';
import IslingtonStreetSign from './IslingtonStreetSign';
import CamdenStreetSign from './CamdenStreetSign';
import GreenwichStreetSign from './GreenwichStreetSign';
import type { ComponentType } from 'react';
import { Fragment } from 'react';
export function IllustrationNote() {
  return (
    <em className="illustration-note">
      Illustrative representation only. Real-world signage may differ
    </em>
  );
}

type SignProps = { name: string; postcode: string; locality?: string };
const signs: readonly [string, ComponentType<SignProps>][] = [
  ['Hammersmith and Fulham', HammersmithFulhamStreetSign],
  ['Kensington and Chelsea', KensingtonChelseaStreetSign],
  ['Islington', IslingtonStreetSign],
  [
    'Brent',
    ({ name, postcode }) => <IslingtonStreetSign borough="Brent" name={name} postcode={postcode} />,
  ],
  ['Camden', CamdenStreetSign],
  ['Redbridge', RedbridgeStreetSign],
  ['Havering', HaveringStreetSign],
  ['Enfield', EnfieldStreetSign],
  ['Harrow', HarrowStreetSign],
  ['Barnet', BarnetStreetSign],
  ['Haringey', HaringeyStreetSign],
  ['Barking and Dagenham', BarkingDagenhamStreetSign],
  [
    'Waltham Forest',
    ({ name, postcode }) => (
      <MertonStreetSign borough="Waltham Forest" name={name} postcode={postcode} />
    ),
  ],
  ['Merton', MertonStreetSign],
  ['Croydon', CroydonStreetSign],
  ['Wandsworth', WandsworthStreetSign],
  ['Newham', NewhamStreetSign],
  ['Tower Hamlets', TowerHamletsStreetSign],
  ['Hackney', HackneyStreetSign],
  ['Westminster', WestminsterStreetSign],
  ['Greenwich', GreenwichStreetSign],
  ['Lewisham', LewishamStreetSign],
  ['Ealing', EalingStreetSign],
  ['Bexley', BexleyStreetSign],
  ['Sutton', ({ name }) => <BexleyStreetSign sutton name={name} />],
  [
    'Kingston upon Thames',
    ({ name, postcode, locality }) => (
      <KingstonStreetSign
        name={name}
        postcode={postcode === 'Unavailable' ? '' : postcode}
        locality={locality}
      />
    ),
  ],
  ['Richmond upon Thames', RichmondStreetSign],
  ['Hounslow', HounslowStreetSign],
  ['Hillingdon', HillingdonStreetSign],
  ['Bromley', BromleyStreetSign],
  ['Southwark', SouthwarkStreetSign],
  ['Lambeth', LambethStreetSign],
  ['City of London', CityStreetSign],
];
export function RoadSigns({
  boroughs,
  county,
  ...props
}: SignProps & { boroughs: string[]; county: string }) {
  return (
    <div className="road-signs">
      {signs.map(
        ([area, Sign]) =>
          (area === 'City of London' ? county.split(', ') : boroughs).includes(area) && (
            <Fragment key={area}>
              <Sign {...props} />
              <IllustrationNote />
            </Fragment>
          ),
      )}
    </div>
  );
}
