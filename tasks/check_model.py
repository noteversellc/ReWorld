"""Validate the exported model and its plan-relative locations."""
import json, struct, pathlib
root = pathlib.Path(__file__).resolve().parents[1]
public = root/'public'
model = root/'model/campus.glb'
with model.open('rb') as f:
    magic, version, size, length, chunk = struct.unpack('<4sIIII',f.read(20))
    assert magic==b'glTF' and version==2 and size==model.stat().st_size
    doc=json.loads(f.read(length))
def bounds(mesh):
    positions=mesh['primitives'][0]['attributes']['POSITION']
    a=doc['accessors'][positions]
    return a['min'],a['max']
meshes={m['name']:bounds(m) for m in doc['meshes']}
for name in ['PaoLibrary','ReadingRoom','MainLibrary','SouthGate','Pavilion','WaterwaysRoads','Track157','Track468','Northwest','Engineering']:
    assert name in meshes
assert meshes['MainLibrary'][0][0]>meshes['PaoLibrary'][1][0]
assert meshes['Track157'][1][0]<0<meshes['Track468'][0][0]
assert meshes['Pavilion'][0][0]>0 and meshes['Pavilion'][0][2]>0
trees=json.loads((public/'trees.json').read_text())
assert all(abs(x-561)>66 or abs(z+276)>75 for x,z in trees)
assert all(abs(x-1287)>132 or abs(z+141)>56 for x,z in trees)
print(len(meshes),'groups,',len(trees),'planting positions')
office,lab=meshes['SmartGridOffice'],meshes['SmartGridLab']
assert lab[1][0] <= office[0][0]+1
assert 11 < lab[1][1] < 13 and 23 < office[1][1] < 25
for low,high in [office,lab]:
    assert 752 < low[0] < high[0] < 883 and 95 < low[2] < high[2] < 218
    assert all(not (low[0]<x<high[0] and low[2]<z<high[2]) for x,z in trees)
for name in ['BicycleRacks','ParkedCars','StreetDetail']:
    assert name in meshes
library=meshes['PaoLibrary']
assert 33 < library[1][1] < 35
assert library[0][2] < -101 and library[1][2] > -51
assert meshes['Pavilion'][1][1] > 12
assert all(not(-46<x<35 and -94<z< -65) for x,z in trees)

# School documentation gives 18.96 m from the finished forecourt to the crown.
lo,hi=meshes['SouthGate']
assert abs(hi[1]-.96-18.96)<.005 and hi[0]-lo[0]>104
hall=meshes['LibraryAtrium']
assert hall[0][0]<756 and hall[1][0]>777
assert hall[0][2]<=-285 and hall[1][2]>=-254
assert 43<meshes['MainLibrary'][1][1]<44
assert meshes['AtriumGlass'][0][1]>5

# VST-144: district interfaces in the Y-up export, metres.
for name in ['LibraryPassage','ReadingRoom','SmartGridPlaza','Lakeside']:
    assert name in meshes
passage,room=meshes['LibraryPassage'],meshes['ReadingRoom']
assert passage[0][2] <= -94 and passage[1][2] >= room[0][2]
assert passage[0][0] < -11 and room[0][0] < -11 < room[1][0]
assert room[1][2] >= -64.4
assert meshes['SouthGate'][0][1] <= .48
assert meshes['Pavilion'][0][1] <= 0 and meshes['Pavilion'][1][0] > 91
plaza=meshes['SmartGridPlaza']
for low,high in [office,lab]:
    assert abs(low[1]-.73)<.005
    for axis in [0,2]:
        assert plaza[0][axis] <= low[axis] < high[axis] <= plaza[1][axis]
print(f"Gate {hi[1]-.96:.2f} m, office/lab tops {office[1][1]:.2f}/{lab[1][1]:.2f} m")
