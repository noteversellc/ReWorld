"""Hand-plotted in the campus plan frame, not surveyed coordinates. See docs/minhang-water.md."""
from shapely import (Polygon, LineString, Point, union_all, constrained_delaunay_triangles,
                     orient_polygons, is_valid_reason, get_parts, set_precision)

def network(xy):
    def outline(points, radius=2):
        p=Polygon([xy(*q) for q in points])
        assert p.is_valid
        return p.buffer(-radius).buffer(radius,quad_segs=4)
    def reach(points,width):
        return LineString([xy(*q) for q in points]).buffer(width/2,quad_segs=5)
    north=outline([(74,283),(500,284),(884,287),(888,273),(1367,273),(1396,278),(1434,284),
                   (1434,298),(1363,289),(1280,290),(1272,284),(897,284),(892,296),(74,294)])
    middle=outline([(74,562),(224,564),(425,562),(540,559),(896,560),(1318,561),
                    (1381,560),(1434,565),(1434,579),(1354,573),(925,572),(540,571),(275,575),(74,571)])
    # The two sides of Danshuibang flare independently at the inlets.
    trunk=outline([(879,132),(883,276),(885,316),(882,326),(867,339),(865,353),(858,365),(860,376),
        (879,386),(886,409),(882,418),(890,448),(883,523),(887,552),(883,559),(868,566),
        (885,580),(890,635),(895,664),(888,695),(893,731),(894,763),(893,801),(899,841),
        (899,866),(901,902),(916,902),(912,848),(910,790),(920,779),(941,773),(911,763),
        (907,745),(914,724),(918,710),(946,708),(930,681),(909,638),(903,587),(917,571),
        (910,559),(901,549),(902,500),(906,479),(899,449),(903,379),(897,352),(899,317),
        (895,286),(891,132)],3)
    south=outline([(74,871),(220,864),(494,854),(745,845),(820,845),(841,851),(905,853),
                   (906,863),(827,860),(816,850),(763,851),(506,860),(274,872),(74,876)],1)
    east=outline([(900,764),(970,764),(995,770),(1100,773),(1418,792),(1434,796),
                  (1434,807),(1004,782),(949,776),(901,781)])
    main=outline([(607,531),(604,501),(606,478),(613,464),(626,454),(650,453),(656,508),
        (662,507),(659,499),(688,500),(695,539),(687,550),(649,552),(625,550),
        (618,545),(616,555),(606,554),(603,538),(614,534),(617,525),(612,521),(607,522)],3)
    small=outline([(542,391),(567,394),(571,407),(584,404),(592,411),(601,405),
                   (598,435),(578,439),(542,438),(539,429)],3)
    garden=union_all([
        reach([(703,316),(722,322),(731,318),(751,308),(764,310),(779,334),(793,349),(812,361)],5),
        reach([(812,361),(790,362),(784,367),(790,377),(788,392),(779,401),(760,398),(747,393),(720,398)],8),
        outline([(712,394),(716,381),(712,364),(720,356),(731,359),(733,396),(723,407),(714,406)],4),
        outline([(806,354),(821,352),(827,367),(816,376),(806,369)],5)])
    # Match the existing raised promenade and its tree row along Zhiyuan Lake.
    arc=[(1287+133*u,178-101*(1-u*u)) for u in [i/80 for i in range(-80,81)]]
    crescent=Polygon(arc+[(1420,190),(1154,190)]).difference(Point(1287,204).buffer(49))
    south_pond=union_all([reach([(373,880),(385,887),(409,886)],7),
        outline([(365,871),(380,869),(390,874),(385,892),(373,891)],3),
        outline([(400,884),(409,878),(419,882),(416,891),(402,892)],2)])
    link=reach([(290,568),(290,578)],5)
    return set_precision(union_all([north,middle,trunk,south,east,main,small,garden,crescent,south_pond,link]),.01)

def triangles(shape):
    for tri in get_parts(constrained_delaunay_triangles(shape)):
        yield list(orient_polygons(tri).exterior.coords)[:3]

def surface(shape,name,height,mesh,flush,bpy,grid):
    # Encode shore distance in UV.x so all bays share the same shallow-water shading.
    rim=shape.boundary
    depths=[]
    inner=shape
    for inset in (1.2,4,10,None):
        core=set_precision(shape.buffer(-inset,quad_segs=2),.01) if inset else Polygon()
        for tri in triangles(inner.difference(core)):
            mesh([(x,y,height) for x,y in tri],[(0,1,2)],'357f86')
            depths.extend(rim.distance(Point(q)) for q in tri)
        inner=core
    flush(name)
    data=bpy.data.objects[name].data
    uv=data.uv_layers.new(name='Shore')
    for loop in data.loops:
        uv.data[loop.index].uv=(depths[loop.vertex_index],0)
    protected=shape.buffer(2.8)
    for group in grid.values():
        group.difference_update([q for q in group if protected.contains(Point(q))])
