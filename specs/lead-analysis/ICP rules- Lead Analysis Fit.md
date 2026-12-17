# ICP rules– Lead Analysis Fit

## Purpose and scope

These rules decide how well a lead fits the Ideal Customer Profile (ICP) of a CRM distributor. The Fit section of the Lead Analysis page applies them.

## ICP criteria

Five criteria are assessed, and their weights add up to 100%. Each one is checked against a single PlayClay lead field.

| # | Criterion | PlayClay field | Match | Partial match | No match | Weight |

| --- | --- | --- | --- | --- | --- | --- |

| 1 | Industry | Industry | Wholesale/distribution, Manufacturing, Professional services, Financial services, Technology | Retail, Healthcare, Education | Government, Non-profit, Personal/individual | 25% |

| 2 | Buyer role | Title | Owner, CEO, Director, VP, Head of Sales, CIO/IT Head | Sales Manager, IT Manager, Operations Manager | Executive, Intern, Student, Consultant | 25% |

| 3 | Lead source | Lead Source | Referral, Partner, Demo request | Webinar, Trade show, Web form | Purchased list, Cold call | 20% |

| 4 | Engagement status | Lead Status | Working, Contacted | Open/New | Unqualified, Not interested | 15% |

| 5 | Lead rating | Rating | Hot | Warm | Cold | 15% |



A value not listed in any column counts as No match. An empty field counts as Not available.

## How the fit score is calculated

The fit score is the share of the available weight that a lead earns. Criteria with no data are left out, so missing data never lowers the score.

Step 1: Assign a value to each result

| Result | Value | Effect |

| --- | --- | --- |

| Match | 1 | Earns the full weight |

| Partial match | 0.5 | Earns half the weight |

| No match | 0 | Earns nothing |

| Not available | — | Left out of the calculation |



Step 2: Calculate points for each criterion

Points = weight × value.

Step 3: Divide by the weight that could be assessed



**Fit score = (points earned ÷ weights of criteria with data) × 100%**

Step 4: Assign the fit label

| Fit score | Label |

| --- | --- |

| 70% or more | Strong fit |

| 40% to 69% | Medium fit |

| Below 40% | Weak fit |

| Fewer than 3 of 5 criteria have data | Not enough data to assess fit |



The page lists every criterion with its result and the value it was based on. Criteria without data show “Not available”.

## Worked example

The example lead scores 73.5%, a Strong fit. It is a Sales Manager at a manufacturing company who came from a webinar. Its status is Working, and it has no rating.

| Criterion | Weight | Lead’s value | Result | Points |

| --- | --- | --- | --- | --- |

| Industry | 25 | Manufacturing | Match (1) | 25 × 1 = 25 |

| Buyer role | 25 | Sales Manager | Partial match (0.5) | 25 × 0.5 = 12.5 |

| Lead source | 20 | Webinar | Partial match (0.5) | 20 × 0.5 = 10 |

| Engagement status | 15 | Working | Match (1) | 15 × 1 = 15 |

| Lead rating | 15 | (empty) | Not available | Left out |

| Total | 85 assessed |  |  | 62.5 |



Points earned: 25 + 12.5 + 10 + 15 = 62.5

Weight assessed: 25 + 25 + 20 + 15 = 85 (Lead rating’s 15 is left out)

Fit score: 62.5 ÷ 85 = 73.5%, which is a Strong fit

If the missing rating were counted as No match, the score would be 62.5 ÷ 100 = 62.5%, a Medium fit. Leaving it out stops the lead being marked down for missing data.

On the page, the Fit section would read: Strong fit (73.5%) · ICP rules v1.0 · Lead rating: Not available.
