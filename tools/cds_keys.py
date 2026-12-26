# Competency (MATH-Cxxxx) for each CDS question in order, assigned by reading every question.
MAP={
'UPSC_CDS_2021_I_MATH_A':'14 11 44 13 104 11 44 20 11 20 43 43 49 42 22 42 43 43 39 43 46 44 46 47 41 3 88 19 24 103 29 30 31 24 24 32 28 19 26 26 35 7 48 12 35 59 112 59 59 113 57 59 59 57 113 113 59 59 61 62 82 82 83 83 82 82 82 83 83 84 83 82 78 78 78 69 69 69 69 84 67 69 73 73 74 74 67 77 69 74 28 85 90 88 88 88 85 85 28 85',
'UPSC_CDS_2022_I_MATH_A':'65 14 7 33 17 44 24 103 43 44 58 69 15 18 44 33 43 79 24 7 14 11 48 103 44 44 26 48 23 88 47 32 30 14 12 47 48 47 67 48 163 47 44 44 47 59 113 59 59 59 113 73 61 62 59 59 59 57 113 113 73 73 84 83 83 82 76 76 83 82 77 76 71 76 77 76 70 68 66 66 69 77 70 82 81 69 69 74 81 78 85 19 28 28 86 86 56 56 56 56',
'UPSC_CDS_2023_II_MATH_A':'44 41 51 26 31 59 26 19 88 90 45 7 17 24 33 20 39 34 42 41 21 44 59 51 59 113 113 59 113 59 62 62 62 62 73 73 44 44 83 83 74 78 20 20 51 51 147 147 45 47 81 83 31 77 110 77 77 78 67 78 110 73 67 22 82 82 19 42 43 59 59 113 79 43 39 47 45 25 32 44 82 73 44 77 88 51 88 19 88 51 163 47 51 44 19 17 88 163 49 73',
'UPSC_CDS_2025_II_MATH_A':'41 44 163 13 39 33 44 41 41 34 11 16 45 20 18 42 14 42 14 14 43 33 44 20 45 44 44 44 33 17 57 113 113 59 59 110 35 35 39 43 59 59 59 59 59 59 59 59 59 59 25 25 29 27 19 19 47 31 163 32 67 83 70 81 73 69 67 67 71 65 77 69 65 63 77 110 83 82 78 78 41 51 11 66 67 76 73 66 77 67 89 89 147 88 88 89 147 147 147 147'}
# Printed answer replaced after re-solving (question: new answer).
FIX={'2021_I':{8:'B'},'2022_I':{46:'B'},'2025_II':{3:'A',4:'A',21:'A',23:'C',41:'C'}}
DISPUTED={
('2021_I',40):'As printed, the ratio gives (x + 1)/(x − 2) = 9/10, which has no positive solution. The printed key says 10, but the text looks misprinted. Check it against the original paper.',
('2021_I',49):'On 0 ≤ x ≤ π/2 the greatest value is 2 and the smallest is −1, so the ratio is −2, which is not an option. The printed key says −3. Check the interval against the original paper.',
('2025_II',9):'Putting x = 2 gives −40, 88, 8 and 16 for the four options, so none has (x − 2) as a factor. The options look misprinted. Check them against the original paper.',
('2025_II',97):'The median gives u + v = 10, but the second mean then gives u ≈ 2.56, not a whole number. One of the printed frequencies looks wrong. Check the table against the original paper.',
('2025_II',98):'This depends on the table in the previous question, whose printed frequencies do not agree with the printed mean. Check it against the original paper.'}
NOTE={('2022_I',96):'“Increased by three times” is read here as rising to three times the budget. Read as rising by three times, the increase would be ₹360.48 lakhs.'}
# Solutions rewritten where the PDF carried working-out notes or the answer changed.
TEXT={
('2021_I',1):dict(guide=['Split into triplets from the right: 4 | 132 | 83P | 759 | 387.','Alternating sum = (387 + 83P + 4) − (759 + 132), where 83P means 830 + P.','Simplify and find P so the result is divisible by 13.']),
('2021_I',8):dict(solution='Option (B) 1. Componendo and dividendo gives (p^2 + 1)/(2p) = 3q/2, so p^2 − 3pq = −1 and p^2 − 3pq + 2 = 1. Check with q = 1: p = (3 + √5)/2, p^2 = (7 + 3√5)/2 and 3pq = (9 + 3√5)/2, which again gives −1 + 2 = 1.',mistake='Stopping at p^2 + 1 = 3pq and forgetting that the question adds 2, not 1.'),
('2021_I',40):dict(guide=['Work = men × days, so y = (x − 1)(x + 1) and z = (x − 2)(x − 1).','Cancel (x − 1) and set the ratio equal to 9/10.'],solution='Not scored. As printed, (x + 1)/(x − 2) = 9/10 gives x = −28, which is impossible. If z were the work of (x + 2) men, (x + 1)/(x + 2) = 9/10 would give x = 8.'),
('2021_I',49):dict(solution='Not scored. The expression is 3 − (sin x + 1)^2. For 0 ≤ x ≤ π/2 it runs from 2 (at x = 0) down to −1 (at x = π/2), so the ratio is −2, which is not among the options.',guide=['Complete the square: 3 − (sin x + 1)^2.','For 0 ≤ x ≤ π/2, sin x runs from 0 to 1.','Find the value at each end and compare.']),
('2021_I',52):dict(guide=['Try θ = 45°: p = √2 − 1 and q = √2 + 1.','Then q(p − 1) = (√2 + 1)(√2 − 2) = −√2.','Add p.']),
('2021_I',59):dict(guide=['The line from the observation point P to the midpoint of the pole bisects the angle at P, and it also halves the opposite side.','So the triangle is isosceles, and P is the same distance x from both ends of the pole.','The pole makes 30° with the ground, so half its length is x cos 30°.']),
('2022_I',44):dict(guide=['Cross-multiply: (x^6 + y^6)(x^2 + y^2) − (x^4 + y^4)^2 = x^2y^2(x^2 − y^2)^2 ≥ 0.','It equals 0 when x = −y, so the first ratio is not always greater.','Neither statement is needed to see this.'],solution='Option (D) Neither required. The difference is x^2y^2(x^2 − y^2)^2, which is never negative but is 0 when x = −y. So the answer is a definite "no" without using either statement.'),
('2022_I',46):dict(hint='Test θ = 30° in both expressions and compare.',guide=['At θ = 30°, x = (1 − √3/2 + 1/2)/(3/2) ≈ 0.423.','The second expression is (1/2 + √3/2 − 1)/(√3/2) ≈ 0.423.','Prove it: compare (sin θ + cos θ − 1)(1 + sin θ) with cos θ(1 − cos θ + sin θ).'],solution='Option (B) x. (sin θ + cos θ − 1)(1 + sin θ) = sin^2θ − 1 + cos θ + sin θ cos θ = cos θ(1 + sin θ − cos θ). Dividing by cos θ(1 + sin θ) gives (sin θ + cos θ − 1)/cos θ = (1 − cos θ + sin θ)/(1 + sin θ) = x.',shortcut='One test angle settles it: at θ = 30° both are about 0.423, so 1/x (about 2.37) is ruled out.',mistake='Assuming the two expressions are reciprocals without testing an angle.'),
('2022_I',63):dict(guide=['From 6x^2 = 4πy^2, x^2/y^2 = 2π/3 ≈ 2.094. This is less than 2.25 = (3/2)^2, so 2x < 3y.','Among solids of equal surface area, the sphere always has the largest volume.']),
('2022_I',93):dict(guide=['2012: 1.6/13.8 ≈ 11.6% (no).','2014: 2.7/10.4 ≈ 26.0% (yes).','2015: 2.7/13.1 ≈ 20.6% (yes).','2016: 1.4/15.8 ≈ 8.9% (no).','2017: 2.2/17.2 ≈ 12.8% (no).']),
('2023_II',59):dict(shortcut='Legs 6 and 3 give 3√5, and 2(6) = 12 with 3(3) = 9 gives the (9, 12, 15) triple.'),
('2023_II',9):dict(hint='The sum of deviations from a number k is n(mean − k). So b/a = (mean − 20)/(mean − 10).',guide=['Set (mean − 20)/(mean − 10) = −4.','Cross-multiply and solve for the mean.'],solution='Option (A) 12. mean − 20 = −4(mean − 10), so 5 × mean = 60 and the mean is 12.'),
('2023_II',31):dict(shortcut='H and h are measured from the same point, so H/h = tan β/tan γ.'),
('2025_II',3):dict(solution='Option (A) 3. The smallest q for a given p is p + 1, so we need (p + 1)^2 − 5p − 4 = p^2 − 3p − 3 < 0. At p = 3 this is −3; at p = 4 it is 1. So the largest p is 3.'),
('2025_II',4):dict(solution='Option (A) One. y must be 2, so x − 2, x and x + 2 must all be prime. One of these three is always a multiple of 3, so the only set is 3, 5, 7. That gives (5, 2, 7, 3).'),
('2025_II',9):dict(solution='Not scored. At x = 2 the four options give −40, 88, 8 and 16, so none of them has (x − 2) as a factor.'),
('2025_II',14):dict(guide=['Cross-multiply and bring everything to one side.','Factorise: (p − r)(p + q + r + s) = 0.','Either factor can be 0.'],hint='Add 1 to both sides, or cross-multiply and factorise.',solution='Option (C) Either p + q + r + s = 0 or p = r. Cross-multiplying gives (p + q)(s + p) − (r + s)(q + r) = (p − r)(p + q + r + s) = 0.'),
('2025_II',21):dict(solution='Option (A) −1/2. The first two fractions add to (a + b)/(c − a). Subtracting (a + 2b + c)/[2(c − a)] leaves (a − c)/[2(c − a)] = −1/2. Check with a = 0, b = 1, c = 2: 1/6 + 2/6 − 1 = −1/2.'),
('2025_II',23):dict(solution='Option (C) 4. x − 2 = 3√2, so x^2 − 4x + 4 = 18 and x^2 − 4x = 14. Then x^2 − 4x − 10 = 4.'),
('2025_II',41):dict(solution='Option (C) (m−q)(n−q)/[(m−p)(n−p)]. tan^2α = (m − q)/(p − m) and tan^2β = (n − p)/(q − n). The ratio is (m − q)(q − n)/[(p − m)(n − p)], and the two sign changes cancel. Check with p = 1, q = 2, sin^2α = 1/2 and sin^2β = 1/4: the ratio is 3, and only this option gives 3.',mistake='Losing track of which bracket belongs to tan β when dividing.'),
('2025_II',97):dict(solution='Not scored. The median gives u + v = 10. The second mean of 17.3 then gives u ≈ 2.56, so the printed frequencies and mean do not agree. The printed key is u = 3.'),
('2025_II',98):dict(solution='Not scored. With the printed key u = 3, v would be 7, but the table in the shared information does not agree with its own mean.')}
OPT={('2022_I',38):['b^2 = a(c + 1)^2','a^2 = b(c + 1)^2','b^2 = a(c − 1)^2','ab^2 = (c + 1)^2'],('2022_I',59):['(√3 + 1)^2','(√3 + 2)^2','(2√3 + 1)^2','(3√3 + 1)^2'],
('2023_II',43):['−1/m^2','1/m^2','2/m','1/m'],('2023_II',80):['(a + b + c)^2','ab + bc + ca','2(ab + bc + ca)','3(ab + bc + ca)'],('2022_I',22):['−1','1','4','6']}
DS23=['One statement alone suffices, not the other','Either statement alone suffices','Both together suffice, neither alone','Cannot be answered even using both']
STEM={('2022_I',22):'Let p = 2^(2n+2) + m and q = 2^(4n) − m (where n is even natural number). What should be the least value of m such that p as well as q is divisible by 5?',
('2022_I',38):'What is the condition that the roots of the equation ax^2 + bx + c = 0 are in the ratio c : 1?',
('2022_I',59):'If tan^2θ + 3 sec θ − 9 = 0, where 0 < θ < 90°, then what is the value of 12 cot^2θ + 3 cosec θ?',
('2023_II',43):'What is (x^2 + ab) / (x^2 + m^2ab) equal to?',('2023_II',80):'If 2s = a + b + c, then what is s^2 + (s − a)(s − b) + (s − b)(s − c) + (s − c)(s − a) equal to?',
('2023_II',32):'Which one of the following is correct?',('2023_II',34):'Which one of the following is correct?',
('2023_II',36):'If the chord AB subtends an angle α and chord CD subtends an angle β at the centre O, then what is the value of tan(β/2) − tan(α/2)?',
('2023_II',38):'What is x^2(px^2 + qy^2 + rz^2) + qr − p^2 equal to?',('2023_II',40):'What is the radius of the base of the cone?',
('2023_II',42):'If m is the area of the circle S and n is the area of semi-circle S_1, then which one of the following is correct?',('2023_II',44):'What is x equal to?',
('2023_II',46):'What is the monthly electricity bill for a house with 7 rooms consuming 300 units?',('2023_II',47):'What is the value of k?',('2023_II',48):'What is the median (approximate value) of the distribution?',
('2023_II',50):'Consider the following statements:\n1. One of the roots of the equation is always less than 1 if a, b and c are all positive.\n2. One of the roots of the equation is always negative if a, b and c are all negative.\nWhich of the statements given above is/are correct?',
('2023_II',87):'What is the average age (in years) of B, C, D, E and G?',('2023_II',88):'What is the difference between the weights (in kg) of G and C?',('2023_II',89):'What is the average weight (in kg) of A, B, C, D, E, F and G?',
('2023_II',90):'Consider the following statements:\n1. The age of F cannot be determined due to insufficient data.\n2. The average weight of D and F is equal to weight of E.\n3. The weight difference is maximum for D and A.\nWhich of the statements given above are correct?',
('2025_II',41):'What is (tan α / tan β)^2 equal to?',('2025_II',42):'If α and β are complementary angles, then which one is correct?',('2025_II',43):'What is (p sin θ + q cos θ) equal to?',('2025_II',44):'What is p^2q^2(p^2 + q^2 + 3) equal to?',
('2025_II',45):'What is tan^2α equal to?',('2025_II',46):'What is tan^2β equal to?',('2025_II',47):'What is sec θ equal to?',('2025_II',48):'What is tan θ equal to?',('2025_II',49):'What is the relation between p and q?',('2025_II',50):'What is tan θ + cot θ equal to?',
('2025_II',97):'What is u?',('2025_II',98):'What is the value of v?',('2025_II',99):'What is k?',('2025_II',100):'What is the mean?',
('2021_I',92):'The percentage of students who have obtained less than or equal to 50% marks is',('2021_I',91):'In which of the countries, the production of cars has increased by more than or equal to 5% in 2016 over 2015?'}
T=lambda t:{'type':'text','text':t}
B=lambda h,*r:{'type':'table','head':h.split('|'),'rows':[x.split('|') for x in r]}
STIM={
('2021_I',91,91):[T('Consider the following data with regard to production of cars (in lakhs):'),B('Country|A|B|C|D|E','Year 2015|35|45|88|75|58','Year 2016|38|47|93|79|60.9')],
('2021_I',92,92):[T('The following table shows the marks of 90 students in a test of 80 marks:'),B('Marks|1–10|11–20|21–30|31–40|41–50|51–60|61–70|71–80','Students|5|8|10|13|18|17|12|7')],
('2021_I',97,100):[T('Different types (I, II, III, IV, V) of multivitamin tablets produced in a company (in lakhs):'),B('Year|I|II|III|IV|V|Total','2000|160|80|70|90|75|475','2001|200|150|85|160|100|695','2002|135|35|44|95|85|394','2003|240|95|120|80|120|655','2004|180|110|85|95|115|585','2005|210|150|100|92|110|662')],
('2022_I',91,92):[T('Age-wise population percentage of a city. The number of persons below 40 years is 10.5 lakhs.'),B('Age (years)|Population','Below 30|14.00%','30–34.99|29.75%','35–39.99|26.25%','40–44.99|0%','45–49.99|18.50%','50 and above|11.50%')],
('2022_I',93,94):[T('Expenditure (₹ lakhs) of a company:'),B('Year|2011|2012|2013|2014|2015|2016|2017','Expenditure|13.8|15.4|10.4|13.1|15.8|17.2|19.4')],
('2022_I',95,96):[T('Budget allocations shown in a pie diagram. Total budget = ₹300.4 lakhs.'),B('Head|A|B|C|D|E','Share|40%|18%|9%|25%|8%')],
('2022_I',97,100):[T('500 candidates appeared in English (E), Hindi (H) and Mathematics (M). Numbers who failed:'),B('Failed in|Candidates','E only|30','H only|75','M only|50','E and H|15','H and M|17','M and E|17','All three|5')],
('2023_II',31,32):None,('2023_II',33,34):None,('2023_II',35,36):None,('2023_II',37,38):None,('2023_II',39,40):None,('2023_II',41,42):None,('2023_II',45,46):None,('2023_II',49,50):None,('2023_II',86,90):None,
('2023_II',43,44):[T('Let (x − a)(x − b) / [(x − ma)(x − mb)] = (x + a)(x + b) / [(x + ma)(x + mb)]; m, a, b > 0.')],
('2023_II',47,48):[T('Grouped weekly wages of workers:'),B('Weekly wages (₹)|2050–2550|2550–3050|3050–3550|3550–4050|4050–4550|4550–5050','Number of workers|5|10|k|8|2|10'),T('The average weekly wage earned by a worker is ₹3,520.')],
('2025_II',41,42):[T('Let p sin^2α + q cos^2α = m and q sin^2β + p cos^2β = n.')],('2025_II',43,44):[T('Let cosec θ − sin θ = p and sec θ − cos θ = q.')],
('2025_II',45,46):[T('Let sin α / sin β = 4√2 / 3 and cos α / cos β = 2√3 / 9.')],('2025_II',47,48):[T('Let (1 + sin θ)/cos θ = p + √(p^2 + 1).')],('2025_II',49,50):[T('Let sin θ + cos θ = p and sec θ + cosec θ = q, where p ≠ 1.')],
('2025_II',97,98):[T('Distances (m) reached by two groups:'),B('Distance|0–5|5–10|10–15|15–20|20–25|25–30','First group|u|v|11|52|75|22','Second group|3u|2v|40|50|30|28'),T('The median of the first group is 20.8 m and the mean of the second group is 17.3 m.')],
('2025_II',99,100):[T('Marks of students:'),B('Marks|Less than 10|Less than 20|Less than 30|Less than 40|Less than 50','Students|5|30|30 + k|48 + k|55 + k'),T('The median is 24.')]}
