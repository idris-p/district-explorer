import type {ExpressionSpecification} from 'maplibre-gl';
// Branding-inspired map shades; see public/data/colours.md for references.
export const boroughColours: Record<string,string> = {
 E09000001:'#B82035', // City of London: heraldic red
 E09000002:'#8F1838', // Barking and Dagenham: burgundy logo
 E09000003:'#008C95', // Barnet: turquoise
 E09000004:'#514184', // Bexley: purple council web palette
 E09000005:'#C34C83', // Brent: magenta in multicolour identity
 E09000006:'#00633E', // Bromley: forest green
 E09000007:'#009DA5', // Camden: turquoise web identity
 E09000008:'#563285', // Croydon: purple civic palette
 E09000009:'#658C24', // Ealing: green tree
 E09000010:'#C63532', // Enfield: red dragon
 E09000011:'#A81C43', // Greenwich: royal red
 E09000012:'#006B54', // Hackney: corporate green
 E09000013:'#3085AE', // Hammersmith and Fulham: blue ribbon
 E09000014:'#D93249', // Haringey: red identity
 E09000015:'#702877', // Harrow: purple logo
 E09000016:'#167AB0', // Havering: blue web palette
 E09000017:'#407C35', // Hillingdon: green web palette
 E09000018:'#9A2268', // Hounslow: berry civic palette
 E09000019:'#007C60', // Islington: green identity
 E09000020:'#254B91', // Kensington and Chelsea: royal blue
 E09000021:'#23466B', // Kingston upon Thames: navy logo
 E09000022:'#1264A0', // Lambeth: blue flag
 E09000023:'#005EB8', // Lewisham: blue (user preference)
 E09000024:'#53366D', // Merton: purple logo
 E09000025:'#CA2776', // Newham: pink web identity
 E09000026:'#C52342', // Redbridge: red logo
 E09000027:'#387D49', // Richmond upon Thames: park green
 E09000028:'#70757A', // Southwark: grey (user preference)
 E09000029:'#7B932B', // Sutton: green tree
 E09000030:'#0096B8', // Tower Hamlets: blue river
 E09000031:'#008578', // Waltham Forest: teal tree
 E09000032:'#584AA0', // Wandsworth: purple contemporary identity
 E09000033:'#9A752A', // Westminster: gold crest, darkened for map contrast
};
export const boroughColour = (id:string) => boroughColours[id] ?? '#52665C';
export const boroughColourExpression: ExpressionSpecification = [
 'match', ['get','id'], 'E09000001', boroughColours.E09000001, ...Object.entries(boroughColours).filter(([id])=>id!=='E09000001').flat(), '#52665C',
];


